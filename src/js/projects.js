import {
  GITHUB_USERNAME,
  getReadmeSummary,
  refreshGitHub,
  subscribe,
} from './github.js';
import { showToast } from './toast.js';
import {
  debounce,
  escapeHtml,
  formatDate,
  formatDateTime,
  formatNumber,
  normalizeText,
  qs,
  qsa,
} from './utils.js';

const PAGE_SIZE = 6;

const LANGUAGE_META = {
  Python: { icon: 'python', accent: '2' },
  JavaScript: { icon: 'javascript', accent: '1' },
  TypeScript: { icon: 'typescript', accent: '1' },
  HTML: { icon: 'html5', accent: '3' },
  CSS: { icon: 'css', accent: '2' },
  Shell: { icon: 'terminal', accent: '1' },
  'Jupyter Notebook': { icon: 'python', accent: '2' },
  Vue: { icon: 'vite', accent: '2' },
  PHP: { icon: 'braces', accent: '1' },
  Java: { icon: 'braces', accent: '1' },
  C: { icon: 'braces', accent: '1' },
  'C++': { icon: 'braces', accent: '1' },
  'C#': { icon: 'braces', accent: '1' },
  Go: { icon: 'braces', accent: '2' },
  Rust: { icon: 'braces', accent: '3' },
  Ruby: { icon: 'braces', accent: '1' },
  Dart: { icon: 'braces', accent: '2' },
};

const summaries = new Map();
const hydratedRepos = new Set();
const filters = {
  query: '',
  language: 'all',
  sort: 'updated',
};

let latestState = {
  status: 'idle',
  profile: null,
  repos: [],
  fetchedAt: null,
  source: null,
  stale: false,
  error: null,
};
let repos = [];
let visibleCount = PAGE_SIZE;
let languageSignature = '';
let prefetchSignature = '';
let activeModalRepoId = null;
let dom = {};

function languageMeta(language) {
  if (language && LANGUAGE_META[language]) return LANGUAGE_META[language];
  return { icon: 'braces', accent: '1' };
}

function externalUrl(value) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
  } catch {
    return null;
  }
}

function skeletonMarkup(count = 3) {
  return Array.from(
    { length: count },
    () => `
      <article class="skeleton-card" aria-hidden="true">
        <div class="skeleton-card__visual skeleton"></div>
        <div class="skeleton-card__body">
          <span class="skeleton skeleton-line skeleton-line--title"></span>
          <span class="skeleton skeleton-line skeleton-line--short"></span>
          <span class="skeleton skeleton-line"></span>
          <span class="skeleton skeleton-line skeleton-line--meta"></span>
          <span class="skeleton skeleton-line skeleton-line--action"></span>
        </div>
      </article>
    `,
  ).join('');
}

function getDescription(repo) {
  return repo.description || summaries.get(repo.id) || '';
}

function cardMarkup(repo, index) {
  const meta = languageMeta(repo.language);
  const language = repo.language || 'Sem linguagem';
  const description = getDescription(repo);
  const updatedAt = repo.pushed_at || repo.updated_at;
  const repoUrl = externalUrl(repo.html_url) || `https://github.com/${repo.full_name}`;
  const hasReadme = Boolean(summaries.get(repo.id));
  const badges = [
    repo.fork ? '<span class="badge">Fork</span>' : '',
    repo.archived ? '<span class="badge badge--warning">Arquivado</span>' : '',
    repo.is_template ? '<span class="badge">Template</span>' : '',
    `<span class="badge badge--silver" data-readme-badge="${repo.id}" ${hasReadme ? '' : 'hidden'}>README</span>`,
  ]
    .filter(Boolean)
    .join('');

  return `
    <article class="project-card spotlight" data-accent="${meta.accent}" data-repo-card="${repo.id}" style="--i: ${index}">
      <div class="project-visual" aria-hidden="true">
        <span class="project-visual__glow"></span>
        <span class="project-visual__mark">
          <svg class="tech-icon"><use href="#i-${meta.icon}"></use></svg>
        </span>
        <span class="project-index">${String(index + 1).padStart(2, '0')}</span>
        <span class="project-visual__lang"><span class="dot"></span>${escapeHtml(language)}</span>
      </div>
      <div class="project-body">
        <div class="project-badges">${badges}</div>
        <h3 class="project-name">${escapeHtml(repo.name)}</h3>
        <p class="project-path">${escapeHtml(repo.full_name)}</p>
        <p class="project-description${description ? '' : ' project-description--empty'}" data-project-description="${repo.id}">${escapeHtml(
          description || 'Descrição não informada na API. Consultando o README público…',
        )}</p>
        <div class="project-meta">
          <span title="Estrelas">
            <svg class="icon" aria-hidden="true"><use href="#i-star"></use></svg>
            ${formatNumber(repo.stargazers_count)}
          </span>
          <span title="Forks">
            <svg class="icon" aria-hidden="true"><use href="#i-git-fork"></use></svg>
            ${formatNumber(repo.forks_count)}
          </span>
          <span title="Última atualização">
            <svg class="icon" aria-hidden="true"><use href="#i-clock"></use></svg>
            ${formatDate(updatedAt)}
          </span>
        </div>
        <div class="project-actions">
          <button class="btn btn--primary btn--sm" type="button" data-open-project="${repo.id}" aria-label="Ver detalhes de ${escapeHtml(repo.name)}">
            Ver projeto
          </button>
          <a class="btn btn--secondary btn--sm" href="${escapeHtml(repoUrl)}" target="_blank" rel="noopener noreferrer" aria-label="Ver código de ${escapeHtml(repo.name)} no GitHub">
            Ver código
          </a>
        </div>
      </div>
    </article>
  `;
}

function sortRepos(list) {
  const items = list.slice();

  if (filters.sort === 'stars') {
    return items.sort(
      (a, b) =>
        b.stargazers_count - a.stargazers_count ||
        new Date(b.pushed_at || b.updated_at || 0) - new Date(a.pushed_at || a.updated_at || 0),
    );
  }

  if (filters.sort === 'name') {
    return items.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR', { sensitivity: 'base' }));
  }

  return items.sort(
    (a, b) => new Date(b.pushed_at || b.updated_at || 0) - new Date(a.pushed_at || a.updated_at || 0),
  );
}

function filteredRepos() {
  const query = normalizeText(filters.query);

  return sortRepos(
    repos.filter((repo) => {
      if (filters.language !== 'all' && repo.language !== filters.language) return false;
      if (!query) return true;

      const haystack = normalizeText(
        [
          repo.name,
          repo.full_name,
          repo.description,
          repo.language,
          summaries.get(repo.id),
          Array.isArray(repo.topics) ? repo.topics.join(' ') : '',
        ]
          .filter(Boolean)
          .join(' '),
      );

      return haystack.includes(query);
    }),
  );
}

function renderLanguageFilters() {
  if (!dom.languageFilters) return;

  const counts = new Map();
  repos.forEach((repo) => {
    if (!repo.language) return;
    counts.set(repo.language, (counts.get(repo.language) || 0) + 1);
  });

  const entries = Array.from(counts.entries()).sort(
    (a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pt-BR', { sensitivity: 'base' }),
  );

  if (filters.language !== 'all' && !counts.has(filters.language)) {
    filters.language = 'all';
  }

  const buttons = [
    `<button class="lang-filter" type="button" data-language="all" aria-pressed="${filters.language === 'all'}">
      Todas <span class="lang-filter__count">${formatNumber(repos.length)}</span>
    </button>`,
    ...entries.map(
      ([language, count]) => `
        <button class="lang-filter" type="button" data-language="${escapeHtml(language)}" aria-pressed="${filters.language === language}">
          ${escapeHtml(language)} <span class="lang-filter__count">${formatNumber(count)}</span>
        </button>
      `,
    ),
  ];

  dom.languageFilters.innerHTML = buttons.join('');
}

function updateActiveLanguageButtons() {
  qsa('[data-language]', dom.languageFilters).forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.language === filters.language));
  });
}

function updateDescription(repo, summary) {
  if (!dom.grid) return;

  const description = qs(`[data-project-description="${repo.id}"]`, dom.grid);
  if (description) {
    if (summary) {
      description.textContent = summary;
      description.classList.remove('project-description--empty');
    } else if (!repo.description) {
      description.textContent = 'Descrição não informada no repositório público.';
      description.classList.add('project-description--empty');
    }
  }

  if (summary) {
    const badge = qs(`[data-readme-badge="${repo.id}"]`, dom.grid);
    if (badge) badge.hidden = false;
  }

  if (dom.modal?.open && activeModalRepoId === repo.id) {
    const modalText = qs('[data-modal-readme-text]', dom.modal);
    if (modalText) {
      modalText.textContent =
        summary || 'O README público não trouxe um resumo textual que pudesse ser exibido.';
    }
  }
}

function hydrateVisibleRepos(list) {
  list.forEach((repo) => {
    if (repo.description || hydratedRepos.has(repo.id)) return;
    hydratedRepos.add(repo.id);

    getReadmeSummary(repo)
      .then((summary) => {
        if (summary) {
          summaries.set(repo.id, summary);
          updateDescription(repo, summary);
        } else {
          updateDescription(repo, null);
        }
      })
      .catch(() => {
        updateDescription(repo, null);
      });
  });
}

function prefetchReadmes(list) {
  const signature = list.map((repo) => `${repo.id}:${repo.pushed_at || repo.updated_at}`).join('|');
  if (prefetchSignature === signature) return;
  prefetchSignature = signature;

  const queue = list.filter((repo) => !repo.description && !hydratedRepos.has(repo.id));
  if (!queue.length) return;

  let index = 0;

  function next() {
    if (index >= queue.length) return;
    const repo = queue[index];
    index += 1;
    hydratedRepos.add(repo.id);

    getReadmeSummary(repo)
      .then((summary) => {
        if (summary) {
          summaries.set(repo.id, summary);
          updateDescription(repo, summary);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (index < queue.length) window.setTimeout(next, 220);
      });
  }

  const start = () => {
    if (document.hidden) {
      window.setTimeout(start, 800);
      return;
    }
    const workers = Math.min(2, queue.length);
    for (let worker = 0; worker < workers; worker += 1) window.setTimeout(next, 500 + worker * 180);
  };

  if ('requestIdleCallback' in window) {
    window.requestIdleCallback(start, { timeout: 2200 });
  } else {
    window.setTimeout(start, 1200);
  }
}

function setHidden(element, hidden) {
  if (element) element.hidden = hidden;
}

function renderSummary(filtered) {
  if (!dom.count) return;

  if (latestState.status === 'idle' || (latestState.status === 'loading' && !repos.length)) {
    dom.count.textContent = 'Consultando repositórios públicos…';
    dom.source.textContent = 'API do GitHub';
    return;
  }

  if (latestState.status === 'error' && !repos.length) {
    dom.count.textContent = 'Consulta indisponível';
    dom.source.textContent = 'API do GitHub · sem conexão';
    return;
  }

  if (!filtered.length) {
    dom.count.textContent = 'Nenhum projeto corresponde aos filtros';
  } else if (filters.query || filters.language !== 'all') {
    dom.count.textContent = `${formatNumber(filtered.length)} de ${formatNumber(repos.length)} repositórios`;
  } else {
    dom.count.textContent = `${formatNumber(repos.length)} repositórios públicos`;
  }

  if (latestState.status === 'loading' && repos.length) {
    dom.source.textContent = `Atualizando · última consulta ${formatDateTime(latestState.fetchedAt)}`;
  } else if (latestState.source === 'cache') {
    dom.source.textContent = `Dados salvos · ${formatDateTime(latestState.fetchedAt)}`;
  } else if (latestState.fetchedAt) {
    dom.source.textContent = `API do GitHub · ${formatDateTime(latestState.fetchedAt)}`;
  } else {
    dom.source.textContent = 'API do GitHub';
  }
}

function renderNotice() {
  if (!dom.notice) return;

  const showStale = latestState.status === 'ready' && latestState.stale && latestState.error && repos.length;

  if (!showStale) {
    dom.notice.hidden = true;
    return;
  }

  const errorMessage = latestState.error?.message || 'A atualização falhou.';
  dom.noticeText.textContent = `${errorMessage} Exibindo a última consulta salva em ${formatDateTime(
    latestState.fetchedAt,
  )}. Nenhum dado fictício foi adicionado.`;
  setHidden(dom.noticeAction, false);
  dom.notice.hidden = false;
}

function renderError() {
  if (!dom.error) return;

  const hasError = latestState.status === 'error' && !repos.length;
  setHidden(dom.error, !hasError);
  if (!hasError) return;

  dom.errorText.textContent =
    latestState.error?.message ||
    'A consulta à API pública do GitHub falhou. Nenhum dado fictício será exibido no lugar.';
  dom.errorDetail.textContent = latestState.error?.detail || '';
}

function renderGrid(filtered) {
  if (!dom.grid) return;

  if (!repos.length) {
    if (latestState.status === 'loading' || latestState.status === 'idle') {
      dom.grid.innerHTML = skeletonMarkup(3);
      dom.grid.hidden = false;
      dom.grid.setAttribute('aria-busy', 'true');
    } else {
      dom.grid.hidden = true;
      dom.grid.setAttribute('aria-busy', 'false');
    }
    return;
  }

  dom.grid.hidden = filtered.length === 0;
  dom.grid.setAttribute('aria-busy', String(latestState.status === 'loading'));

  if (!filtered.length) {
    dom.grid.innerHTML = '';
    return;
  }

  const visible = filtered.slice(0, visibleCount);
  dom.grid.innerHTML = visible.map((repo, index) => cardMarkup(repo, index)).join('');
  hydrateVisibleRepos(visible);
  prefetchReadmes(repos);
}

function renderMore(filtered) {
  if (!dom.more) return;

  const hasRepos = filtered.length > 0;
  const exceedsPage = filtered.length > PAGE_SIZE;

  if (!hasRepos || !exceedsPage) {
    dom.more.hidden = true;
    return;
  }

  dom.more.hidden = false;
  const remaining = filtered.length - visibleCount;
  setHidden(dom.loadMore, remaining <= 0);
  dom.loadMoreNote.textContent =
    remaining > 0
      ? `Mostrando ${formatNumber(visibleCount)} de ${formatNumber(filtered.length)} projetos.`
      : `Todos os ${formatNumber(filtered.length)} projetos foram carregados.`;
}

function renderEmpty(filtered) {
  if (!dom.empty) return;

  const showEmpty =
    filtered.length === 0 && (repos.length > 0 || latestState.status === 'ready');
  setHidden(dom.empty, !showEmpty);
  if (!showEmpty) return;

  if (!repos.length) {
    dom.emptyText.textContent = 'Este perfil ainda não possui repositórios públicos.';
  } else if (filters.query || filters.language !== 'all') {
    dom.emptyText.textContent = 'Nenhum repositório combina com a busca e o filtro atuais.';
  } else {
    dom.emptyText.textContent = 'Não há projetos públicos para exibir neste momento.';
  }
}

function render() {
  if (!dom.grid) return;

  const filtered = filteredRepos();
  visibleCount = Math.min(Math.max(visibleCount, PAGE_SIZE), Math.max(filtered.length, PAGE_SIZE));

  renderSummary(filtered);
  renderNotice();
  renderError();
  renderGrid(filtered);
  renderMore(filtered);
  renderEmpty(filtered);

  if (dom.refresh) {
    const loading = latestState.status === 'loading';
    dom.refresh.disabled = loading;
    dom.refresh.classList.toggle('is-loading', loading);
    dom.refresh.setAttribute('aria-busy', String(loading));
  }
}

function openModal(repo) {
  if (!dom.modal) return;

  const repoUrl = externalUrl(repo.html_url) || `https://github.com/${repo.full_name}`;
  const homepage = externalUrl(repo.homepage);
  const description = repo.description;
  const summary = summaries.get(repo.id);
  const topics = Array.isArray(repo.topics) ? repo.topics.filter(Boolean) : [];
  const meta = languageMeta(repo.language);

  activeModalRepoId = repo.id;
  dom.modal.dataset.projectId = String(repo.id);
  dom.modalTitle.textContent = repo.name;
  dom.modalPath.textContent = repo.full_name;

  const readmeBlock = !repo.description
    ? `
      <div class="project-modal__readme">
        <span class="project-modal__readme-label">Resumo do README público</span>
        <p data-modal-readme-text>${
          summary
            ? escapeHtml(summary)
            : 'Consultando o primeiro parágrafo público do README deste repositório…'
        }</p>
      </div>
    `
    : '';

  dom.modalBody.innerHTML = `
    <p class="project-modal__desc">${escapeHtml(
      description || 'O repositório não possui descrição textual na API pública do GitHub.',
    )}</p>
    ${readmeBlock}
    <div class="project-modal__meta">
      <div class="project-modal__meta-item">
        <span class="project-modal__meta-label">Linguagem</span>
        <span class="project-modal__meta-value">
          <svg class="tech-icon" aria-hidden="true"><use href="#i-${meta.icon}"></use></svg>
          ${escapeHtml(repo.language || 'Não informada')}
        </span>
      </div>
      <div class="project-modal__meta-item">
        <span class="project-modal__meta-label">Atualizado</span>
        <span class="project-modal__meta-value">
          <svg class="icon" aria-hidden="true"><use href="#i-clock"></use></svg>
          ${formatDate(repo.pushed_at || repo.updated_at)}
        </span>
      </div>
      <div class="project-modal__meta-item">
        <span class="project-modal__meta-label">Métricas</span>
        <span class="project-modal__meta-value">
          <svg class="icon" aria-hidden="true"><use href="#i-star"></use></svg>
          ${formatNumber(repo.stargazers_count)} · ${formatNumber(repo.forks_count)} forks
        </span>
      </div>
    </div>
    ${
      topics.length
        ? `<div class="project-modal__topics" aria-label="Tópicos do repositório">${topics
            .map((topic) => `<span class="badge">${escapeHtml(topic)}</span>`)
            .join('')}</div>`
        : ''
    }
    <div class="project-modal__actions">
      <a class="btn btn--primary" href="${escapeHtml(repoUrl)}" target="_blank" rel="noopener noreferrer">
        Ver código no GitHub
        <svg class="icon" aria-hidden="true"><use href="#i-arrow-up-right"></use></svg>
      </a>
      ${
        homepage
          ? `<a class="btn btn--secondary" href="${escapeHtml(homepage)}" target="_blank" rel="noopener noreferrer">
              Abrir homepage
              <svg class="icon" aria-hidden="true"><use href="#i-external-link"></use></svg>
            </a>`
          : ''
      }
    </div>
    <p class="project-modal__note">
      Dados públicos consultados na API do GitHub. Estrelas, forks, linguagem e datas são os valores reais do
      repositório no momento da consulta.
    </p>
  `;

  if (!repo.description && !summary) {
    getReadmeSummary(repo).then((readmeSummary) => {
      if (!readmeSummary) {
        const modalText = qs('[data-modal-readme-text]', dom.modal);
        if (modalText) modalText.textContent = 'O README público não trouxe um resumo textual que pudesse ser exibido.';
        return;
      }

      summaries.set(repo.id, readmeSummary);
      updateDescription(repo, readmeSummary);
    });
  }

  if (!dom.modal.open) {
    if (typeof dom.modal.showModal === 'function') {
      dom.modal.showModal();
    } else {
      dom.modal.setAttribute('open', '');
    }
    document.body.classList.add('no-scroll');
  }

  dom.modal.querySelector('[data-close-project]')?.focus();
}

function closeModal() {
  if (!dom.modal?.open) {
    document.body.classList.remove('no-scroll');
    return;
  }
  dom.modal.close();
  document.body.classList.remove('no-scroll');
}

function resetFilters() {
  filters.query = '';
  filters.language = 'all';
  visibleCount = PAGE_SIZE;

  if (dom.search) dom.search.value = '';
  if (dom.searchClear) dom.searchClear.hidden = true;
  updateActiveLanguageButtons();
  render();
}

async function handleRefresh() {
  if (latestState.status === 'loading') return;

  if (dom.refresh) {
    dom.refresh.disabled = true;
    dom.refresh.classList.add('is-loading');
  }

  const result = await refreshGitHub();

  if (result.status === 'error' || result.stale) {
    showToast('Não foi possível atualizar agora. Os dados salvos foram mantidos.');
  } else {
    showToast('Dados públicos do GitHub atualizados.');
  }
}

function bindEvents() {
  dom.search?.addEventListener(
    'input',
    debounce((event) => {
      filters.query = event.target.value.trim();
      visibleCount = PAGE_SIZE;
      if (dom.searchClear) dom.searchClear.hidden = !filters.query;
      render();
    }, 150),
  );

  dom.search?.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && dom.search.value) {
      event.preventDefault();
      resetFilters();
    }
  });

  dom.searchClear?.addEventListener('click', () => {
    if (dom.search) dom.search.value = '';
    filters.query = '';
    visibleCount = PAGE_SIZE;
    dom.searchClear.hidden = true;
    dom.search?.focus();
    render();
  });

  dom.sort?.addEventListener('change', (event) => {
    filters.sort = event.target.value;
    visibleCount = PAGE_SIZE;
    render();
  });

  dom.languageFilters?.addEventListener('click', (event) => {
    const button = event.target.closest('[data-language]');
    if (!button) return;

    filters.language = button.dataset.language || 'all';
    visibleCount = PAGE_SIZE;
    updateActiveLanguageButtons();
    render();
  });

  dom.loadMore?.addEventListener('click', () => {
    visibleCount += PAGE_SIZE;
    render();
  });

  dom.clearFilters?.addEventListener('click', resetFilters);
  dom.refresh?.addEventListener('click', handleRefresh);
  dom.retry?.addEventListener('click', handleRefresh);
  dom.noticeAction?.addEventListener('click', handleRefresh);

  dom.grid?.addEventListener('click', (event) => {
    const trigger = event.target.closest('[data-open-project]');
    if (!trigger) return;

    const repo = repos.find((item) => String(item.id) === trigger.dataset.openProject);
    if (repo) openModal(repo);
  });

  qsa('[data-close-project]').forEach((button) => {
    button.addEventListener('click', closeModal);
  });

  dom.modal?.addEventListener('click', (event) => {
    if (event.target === dom.modal) closeModal();
  });

  dom.modal?.addEventListener('close', () => {
    document.body.classList.remove('no-scroll');
    activeModalRepoId = null;
    delete dom.modal.dataset.projectId;
  });

  dom.modal?.addEventListener('cancel', () => {
    document.body.classList.remove('no-scroll');
  });
}

function handleState(nextState) {
  latestState = nextState;
  repos = nextState.repos;

  const signature = repos.map((repo) => `${repo.id}:${repo.language}`).join('|');
  if (signature !== languageSignature) {
    languageSignature = signature;
    renderLanguageFilters();
  } else {
    updateActiveLanguageButtons();
  }

  render();
}

export function initProjects() {
  dom = {
    search: qs('#project-search'),
    searchClear: qs('#search-clear'),
    sort: qs('#project-sort'),
    refresh: qs('#refresh-projects'),
    languageFilters: qs('#language-filters'),
    count: qs('#projects-count'),
    source: qs('#projects-source'),
    notice: qs('#projects-notice'),
    noticeText: qs('#projects-notice-text'),
    noticeAction: qs('#projects-notice-action'),
    grid: qs('#projects-grid'),
    empty: qs('#projects-empty'),
    emptyText: qs('#projects-empty-text'),
    error: qs('#projects-error'),
    errorText: qs('#projects-error-text'),
    errorDetail: qs('#projects-error-detail'),
    more: qs('#projects-more'),
    loadMore: qs('#load-more'),
    loadMoreNote: qs('#load-more-note'),
    clearFilters: qs('#clear-filters'),
    retry: qs('#retry-projects'),
    modal: qs('#project-modal'),
    modalTitle: qs('#project-modal-title'),
    modalPath: qs('#project-modal-path'),
    modalBody: qs('#project-modal-body'),
  };

  if (!dom.grid) return;

  if (dom.sort) dom.sort.value = filters.sort;
  bindEvents();
  subscribe(handleState);
}
