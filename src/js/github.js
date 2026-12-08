import { formatDateTime, storage, truncate } from './utils.js';

export const GITHUB_USERNAME = 'aureliosousaif-ops';

const API_ROOT = 'https://api.github.com';
const GITHUB_CACHE_KEY = 'sousadev:github:v2';
const README_CACHE_KEY = 'sousadev:readmes:v2';
const README_MAX_AGE = 1000 * 60 * 60 * 24 * 7;
const MAX_README_CACHE_ENTRIES = 120;

const listeners = new Set();
const readmeRequests = new Map();
let readmeStore = null;
let inflightRequest = null;

let state = {
  status: 'idle',
  profile: null,
  repos: [],
  fetchedAt: null,
  source: null,
  stale: false,
  error: null,
  rateLimit: null,
};

export class GitHubError extends Error {
  constructor(message, { status = 0, rateLimit = null, apiMessage = '', cause = null } = {}) {
    super(message, { cause });
    this.name = 'GitHubError';
    this.status = status;
    this.rateLimit = rateLimit;
    this.apiMessage = apiMessage;
  }
}

function getState() {
  return {
    ...state,
    profile: state.profile ? { ...state.profile } : null,
    repos: state.repos.slice(),
    error: state.error ? { ...state.error } : null,
    rateLimit: state.rateLimit ? { ...state.rateLimit } : null,
  };
}

function setState(partial) {
  state = { ...state, ...partial };
  const snapshot = getState();
  listeners.forEach((listener) => listener(snapshot));
}

export function subscribe(listener) {
  listeners.add(listener);
  listener(getState());
  return () => listeners.delete(listener);
}

function pickProfile(profile) {
  return {
    login: profile.login,
    name: profile.name || null,
    bio: profile.bio || null,
    public_repos: Number(profile.public_repos) || 0,
    followers: Number(profile.followers) || 0,
    following: Number(profile.following) || 0,
    avatar_url: profile.avatar_url || null,
    html_url: profile.html_url || `https://github.com/${GITHUB_USERNAME}`,
    created_at: profile.created_at || null,
    updated_at: profile.updated_at || null,
  };
}

function pickRepo(repo) {
  return {
    id: repo.id,
    name: repo.name,
    full_name: repo.full_name,
    html_url: repo.html_url,
    description: repo.description || null,
    homepage: repo.homepage || null,
    language: repo.language || null,
    topics: Array.isArray(repo.topics) ? repo.topics.slice(0, 10) : [],
    stargazers_count: Number(repo.stargazers_count) || 0,
    forks_count: Number(repo.forks_count) || 0,
    open_issues_count: Number(repo.open_issues_count) || 0,
    updated_at: repo.updated_at || null,
    pushed_at: repo.pushed_at || null,
    created_at: repo.created_at || null,
    fork: Boolean(repo.fork),
    archived: Boolean(repo.archived),
    is_template: Boolean(repo.is_template),
    default_branch: repo.default_branch || 'main',
    owner: { login: repo.owner?.login || GITHUB_USERNAME },
    license: repo.license?.spdx_id || repo.license?.name || null,
    size: Number(repo.size) || 0,
  };
}

function readCache() {
  const cached = storage.getJSON(GITHUB_CACHE_KEY);
  if (!cached || typeof cached !== 'object') return null;
  if (!cached.profile || !Array.isArray(cached.repos)) return null;
  if (!Number.isFinite(Number(cached.fetchedAt))) return null;

  return {
    profile: pickProfile(cached.profile),
    repos: cached.repos.map((repo) => pickRepo(repo)),
    fetchedAt: Number(cached.fetchedAt),
    rateLimit: cached.rateLimit || null,
  };
}

function writeCache(payload) {
  storage.setJSON(GITHUB_CACHE_KEY, payload);
}

function readRateLimit(headers) {
  const remaining = headers.get('x-ratelimit-remaining');
  const reset = headers.get('x-ratelimit-reset');
  const limit = headers.get('x-ratelimit-limit');

  if (remaining === null && reset === null && limit === null) return null;

  return {
    remaining: remaining === null ? null : Number(remaining),
    reset: reset === null ? null : Number(reset) * 1000,
    limit: limit === null ? null : Number(limit),
  };
}

function mergeRateLimit(current, next) {
  if (!next) return current;
  if (!current) return next;

  const currentRemaining = Number.isFinite(current.remaining) ? current.remaining : Infinity;
  const nextRemaining = Number.isFinite(next.remaining) ? next.remaining : Infinity;

  return nextRemaining <= currentRemaining ? next : current;
}

function rateLimitMessage(rateLimit) {
  const reset = rateLimit?.reset
    ? ` O limite público será renovado em ${formatDateTime(new Date(rateLimit.reset).toISOString())}.`
    : '';
  return `O limite de requisições públicas do GitHub foi atingido.${reset}`;
}

async function requestJSON(url, { signal } = {}) {
  let response;

  try {
    response = await fetch(url, {
      signal,
      cache: 'no-store',
      headers: {
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
      },
    });
  } catch (cause) {
    if (cause?.name === 'AbortError') throw cause;
    throw new GitHubError('Não foi possível conectar à API do GitHub. Verifique sua conexão.', {
      cause,
    });
  }

  const rateLimit = readRateLimit(response.headers);

  if (!response.ok) {
    let apiMessage = '';
    try {
      const payload = await response.json();
      apiMessage = typeof payload?.message === 'string' ? payload.message : '';
    } catch {
      // A resposta de erro pode não ser JSON.
    }

    const isRateLimited =
      response.status === 429 ||
      (response.status === 403 && (rateLimit?.remaining === 0 || /rate limit/i.test(apiMessage)));

    const message = isRateLimited
      ? rateLimitMessage(rateLimit)
      : response.status === 404
        ? 'O perfil público solicitado não foi encontrado no GitHub.'
        : `A API do GitHub respondeu com HTTP ${response.status}.`;

    throw new GitHubError(message, {
      status: response.status,
      rateLimit,
      apiMessage,
    });
  }

  let data;
  try {
    data = await response.json();
  } catch (cause) {
    throw new GitHubError('A API do GitHub devolveu uma resposta ilegível.', { cause });
  }

  return {
    data,
    rateLimit,
    link: response.headers.get('link') || '',
  };
}

function parseNextLink(linkHeader) {
  const match = linkHeader.match(/<([^>]+)>\s*;\s*rel="next"/i);
  return match ? match[1] : '';
}

async function fetchProfile({ signal } = {}) {
  const result = await requestJSON(`${API_ROOT}/users/${GITHUB_USERNAME}`, { signal });
  if (!result.data || typeof result.data !== 'object') {
    throw new GitHubError('A API do GitHub devolveu um perfil inválido.');
  }
  return { profile: pickProfile(result.data), rateLimit: result.rateLimit };
}

async function fetchRepositories({ signal } = {}) {
  let url = `${API_ROOT}/users/${GITHUB_USERNAME}/repos?per_page=100&sort=updated&direction=desc`;
  const repos = [];
  const seen = new Set();
  let rateLimit = null;
  let page = 0;

  while (url && page < 10) {
    const result = await requestJSON(url, { signal });
    if (!Array.isArray(result.data)) {
      throw new GitHubError('A API do GitHub devolveu uma lista de projetos inválida.');
    }

    result.data.forEach((repo) => {
      if (repo?.private || seen.has(repo.id)) return;
      seen.add(repo.id);
      repos.push(pickRepo(repo));
    });

    rateLimit = mergeRateLimit(rateLimit, result.rateLimit);
    url = parseNextLink(result.link);
    page += 1;
  }

  return { repos, rateLimit };
}

function errorInfo(error) {
  if (error?.name === 'GitHubError') {
    return {
      message: error.message,
      detail: [
        error.status ? `HTTP ${error.status}` : '',
        error.apiMessage && error.apiMessage !== error.message ? error.apiMessage : '',
      ]
        .filter(Boolean)
        .join(' · '),
      rateLimit: error.rateLimit || null,
    };
  }

  return {
    message: 'Não foi possível consultar os dados públicos do GitHub agora.',
    detail: error?.message || '',
    rateLimit: null,
  };
}

export async function loadGitHub() {
  if (inflightRequest) return inflightRequest;

  const cached = readCache();

  if (cached) {
    setState({
      status: 'loading',
      profile: cached.profile,
      repos: cached.repos,
      fetchedAt: cached.fetchedAt,
      source: 'cache',
      stale: Date.now() - cached.fetchedAt > 1000 * 60 * 30,
      error: null,
      rateLimit: cached.rateLimit,
    });
  } else {
    setState({
      status: 'loading',
      profile: null,
      repos: [],
      fetchedAt: null,
      source: null,
      stale: false,
      error: null,
      rateLimit: null,
    });
  }

  inflightRequest = (async () => {
    try {
      const [profileResult, repositoriesResult] = await Promise.all([fetchProfile(), fetchRepositories()]);
      const fetchedAt = Date.now();
      const payload = {
        profile: profileResult.profile,
        repos: repositoriesResult.repos,
        fetchedAt,
        rateLimit: mergeRateLimit(profileResult.rateLimit, repositoriesResult.rateLimit),
      };

      writeCache(payload);
      setState({
        status: 'ready',
        profile: payload.profile,
        repos: payload.repos,
        fetchedAt,
        source: 'network',
        stale: false,
        error: null,
        rateLimit: payload.rateLimit,
      });
    } catch (error) {
      const fallback = readCache();
      if (fallback) {
        setState({
          status: 'ready',
          profile: fallback.profile,
          repos: fallback.repos,
          fetchedAt: fallback.fetchedAt,
          source: 'cache',
          stale: true,
          error: errorInfo(error),
          rateLimit: fallback.rateLimit,
        });
      } else {
        setState({
          status: 'error',
          profile: null,
          repos: [],
          fetchedAt: null,
          source: null,
          stale: false,
          error: errorInfo(error),
          rateLimit: error?.rateLimit || null,
        });
      }
    } finally {
      inflightRequest = null;
    }

    return getState();
  })();

  return inflightRequest;
}

export function refreshGitHub() {
  return loadGitHub();
}

function getReadmeStore() {
  if (readmeStore) return readmeStore;
  const cached = storage.getJSON(README_CACHE_KEY, {});
  readmeStore = cached && typeof cached === 'object' && !Array.isArray(cached) ? cached : {};
  return readmeStore;
}

function saveReadmeStore() {
  const store = getReadmeStore();
  const entries = Object.entries(store);
  if (entries.length > MAX_README_CACHE_ENTRIES) {
    entries
      .sort((a, b) => Number(b[1]?.at) - Number(a[1]?.at))
      .slice(MAX_README_CACHE_ENTRIES)
      .forEach(([key]) => delete store[key]);
  }
  storage.setJSON(README_CACHE_KEY, store);
}

function readmeCacheKey(repo) {
  return `${repo.full_name}@${repo.pushed_at || repo.updated_at || 'unknown'}`;
}

function cleanMarkdown(markdown) {
  let text = String(markdown || '')
    .replace(/^---\s*[\s\S]*?\s*---\s*/m, ' ')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/~~~[\s\S]*?~~~/g, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/!\[[^\]]*]\([^)]*\)/g, ' ')
    .replace(/\[!\[[^\]]*]\([^)]*\)]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)]\([^)]*\)/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/^\s{0,3}>\s?/gm, '')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/^\s*\d+\.\s+/gm, '')
    .replace(/^\s*\|.*\|\s*$/gm, ' ')
    .replace(/[*_~`]/g, '')
    .replace(/[ \t]+/g, ' ');

  const paragraphs = text
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  const meaningful = paragraphs.find((paragraph) => {
    if (paragraph.length < 40) return false;
    if (/^(badge|build|licen[cs]e|status|coverage|version|downloads?)\b/i.test(paragraph)) return false;
    return true;
  });

  text = meaningful || paragraphs.find((paragraph) => paragraph.length > 20) || '';
  return truncate(text, 260);
}

function decodeReadmeBuffer(buffer) {
  const bytes = new Uint8Array(buffer);
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return new TextDecoder('utf-16le').decode(bytes);
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return new TextDecoder('utf-16be').decode(bytes);
  }

  const sampleLength = Math.min(bytes.length, 400);
  let zeroBytes = 0;
  for (let index = 0; index < sampleLength; index += 1) {
    if (bytes[index] === 0) zeroBytes += 1;
  }

  if (sampleLength > 0 && zeroBytes / sampleLength > 0.12) {
    return new TextDecoder('utf-16le').decode(bytes);
  }

  return new TextDecoder('utf-8').decode(bytes);
}

async function fetchReadme(repo) {
  const branch = repo.default_branch || 'main';
  const base = `https://raw.githubusercontent.com/${repo.full_name}/${encodeURIComponent(branch).replace(/%2F/g, '/')}/`;

  try {
    const response = await fetch(`${base}README.md`, { cache: 'default' });
    if (!response.ok) return null;

    const buffer = await response.arrayBuffer();
    if (!buffer.byteLength) return null;

    const markdown = decodeReadmeBuffer(buffer);
    if (!markdown.trim()) return null;

    return cleanMarkdown(markdown) || null;
  } catch {
    // O README é complementar; uma falha não deve interromper a página.
    return null;
  }
}

export async function getReadmeSummary(repo) {
  if (!repo?.full_name) return null;

  const key = readmeCacheKey(repo);
  const store = getReadmeStore();
  const cached = store[key];

  if (cached && typeof cached.text === 'string' && Date.now() - Number(cached.at || 0) < README_MAX_AGE) {
    return cached.text || null;
  }

  if (readmeRequests.has(key)) return readmeRequests.get(key);

  const request = fetchReadme(repo)
    .then((text) => {
      store[key] = { text: text || '', at: Date.now() };
      saveReadmeStore();
      return text;
    })
    .catch(() => null)
    .finally(() => {
      readmeRequests.delete(key);
    });

  readmeRequests.set(key, request);
  return request;
}
