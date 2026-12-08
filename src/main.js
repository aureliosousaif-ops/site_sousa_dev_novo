import { initAnimations } from './js/animations.js';
import { loadGitHub } from './js/github.js';
import { initIntro } from './js/intro.js';
import { initNavigation } from './js/navigation.js';
import { initProjects } from './js/projects.js';
import { initStats } from './js/stats.js';

function boot() {
  initNavigation();
  initProjects();
  initStats();

  let animationsStarted = false;
  let fallbackTimer = 0;

  function startAnimations() {
    if (animationsStarted) return;
    animationsStarted = true;
    window.clearTimeout(fallbackTimer);
    document.removeEventListener('sousadev:intro-complete', startAnimations);
    initAnimations();
  }

  let introStarted = false;
  try {
    introStarted = initIntro();
  } catch (error) {
    console.error('Falha ao iniciar a abertura cinematográfica.', error);
  }

  if (introStarted) {
    document.addEventListener('sousadev:intro-complete', startAnimations, { once: true });
    // Rede de segurança: nunca deixa o portfólio sem animações.
    fallbackTimer = window.setTimeout(startAnimations, 12000);
  } else {
    startAnimations();
  }

  loadGitHub().catch((error) => {
    console.error('Falha inesperada ao carregar os dados do GitHub.', error);
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}
