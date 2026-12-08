import { subscribe } from './github.js';
import {
  escapeHtml,
  formatDateTime,
  formatNumber,
  prefersReducedMotion,
  qsa,
} from './utils.js';

const LANGUAGE_COLORS = {
  Python: '0, 217, 255',
  JavaScript: '77, 163, 255',
  TypeScript: '0, 107, 255',
  HTML: '177, 210, 255',
  CSS: '126, 234, 255',
  Shell: '200, 212, 230',
  'Jupyter Notebook': '0, 217, 255',
};

const runningAnimations = new WeakMap();
let statElements = {};
let barsElement = null;
let noteElement = null;

function animateNumber(element, target) {
  if (!element) return;

  const value = Number(target) || 0;
  const previous = element.dataset.value;

  if (previous !== undefined && previous !== '' && Number(previous) === value) return;
  element.dataset.value = String(value);
  element.classList.remove('is-unavailable');

  const activeFrame = runningAnimations.get(element);
  if (activeFrame) window.cancelAnimationFrame(activeFrame);

  if (prefersReducedMotion() || value === 0) {
    element.textContent = formatNumber(value);
    return;
  }

  const start = performance.now();
  const duration = 820;

  const tick = (now) => {
    const progress = Math.min((now - start) / duration, 1);
    const eased = 1 - Math.pow(1 - progress, 3);
    element.textContent = formatNumber(Math.round(value * eased));

    if (progress < 1) {
      runningAnimations.set(element, window.requestAnimationFrame(tick));
    } else {
      element.textContent = formatNumber(value);
      runningAnimations.delete(element);
    }
  };

  runningAnimations.set(element, window.requestAnimationFrame(tick));
}

function resetStat(element) {
  if (!element) return;
  const activeFrame = runningAnimations.get(element);
  if (activeFrame) window.cancelAnimationFrame(activeFrame);
  runningAnimations.delete(element);
  element.dataset.value = '';
  element.textContent = '—';
  element.classList.add('is-unavailable');
}

function languageColor(language) {
  return LANGUAGE_COLORS[language] || '0, 217, 255';
}

function renderLanguageBars(entries, totalWithLanguage) {
  if (!barsElement) return;

  if (!entries.length) {
    barsElement.innerHTML = '';
    return;
  }

  barsElement.innerHTML = entries
    .map(([language, count]) => {
      const percentage = totalWithLanguage ? Math.round((count / totalWithLanguage) * 100) : 0;
      return `
        <li class="language-bar" aria-label="${escapeHtml(language)}: ${formatNumber(count)} ${
          count === 1 ? 'repositório' : 'repositórios'
        }, ${percentage}%">
          <span class="language-bar__name" style="--accent-2: ${languageColor(language)}">
            <span class="dot" aria-hidden="true"></span>
            ${escapeHtml(language)}
          </span>
          <span class="language-bar__track" aria-hidden="true">
            <span class="language-bar__fill" style="--bar: ${percentage}%"></span>
          </span>
          <span class="language-bar__count">${formatNumber(count)}</span>
        </li>
      `;
    })
    .join('');

  const bars = qsa('.language-bar', barsElement);
  if (prefersReducedMotion()) {
    bars.forEach((bar) => bar.classList.add('is-ready'));
  } else {
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        bars.forEach((bar) => bar.classList.add('is-ready'));
      });
    });
  }
}

function render(state) {
  const repos = state.repos;
  const hasData = repos.length > 0;
  const repoCount = state.profile?.public_repos ?? repos.length;

  if (!hasData) {
    Object.values(statElements).forEach(resetStat);
    if (barsElement) barsElement.innerHTML = '';

    if (noteElement) {
      noteElement.textContent =
        state.status === 'error'
          ? 'Dados públicos indisponíveis no momento. Os números não são estimados.'
          : 'Aguardando dados públicos do GitHub. Nenhum valor é estimado.';
    }
    return;
  }

  const stars = repos.reduce((total, repo) => total + (Number(repo.stargazers_count) || 0), 0);
  const forks = repos.reduce((total, repo) => total + (Number(repo.forks_count) || 0), 0);

  const languageCounts = new Map();
  repos.forEach((repo) => {
    if (!repo.language) return;
    languageCounts.set(repo.language, (languageCounts.get(repo.language) || 0) + 1);
  });

  const languageEntries = Array.from(languageCounts.entries()).sort(
    (a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pt-BR', { sensitivity: 'base' }),
  );

  animateNumber(statElements.repos, repoCount);
  animateNumber(statElements.stars, stars);
  animateNumber(statElements.forks, forks);
  animateNumber(statElements.languages, languageEntries.length);
  animateNumber(statElements['languages-count'], languageEntries.length);

  renderLanguageBars(languageEntries, repos.filter((repo) => repo.language).length);

  if (noteElement) {
    const withLanguage = repos.filter((repo) => repo.language).length;
    const dateLabel = formatDateTime(state.fetchedAt);
    const sourceLabel =
      state.source === 'cache'
        ? `Dados salvos em ${dateLabel}`
        : `Consulta à API do GitHub em ${dateLabel}`;

    noteElement.textContent = `${sourceLabel} · ${formatNumber(withLanguage)} de ${formatNumber(
      repos.length,
    )} repositórios com linguagem principal identificada. Nenhum valor é estimado.`;
  }
}

export function initStats() {
  statElements = {
    repos: document.querySelector('[data-stat="repos"]'),
    stars: document.querySelector('[data-stat="stars"]'),
    forks: document.querySelector('[data-stat="forks"]'),
    languages: document.querySelector('[data-stat="languages"]'),
    'languages-count': document.querySelector('[data-stat="languages-count"]'),
  };

  barsElement = document.querySelector('#language-bars');
  noteElement = document.querySelector('#languages-note');

  subscribe(render);
}
