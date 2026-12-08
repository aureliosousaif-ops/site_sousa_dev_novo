import { qs, qsa, rafThrottle } from './utils.js';

export function initNavigation() {
  const header = qs('[data-header]');
  const progressBar = qs('#scroll-progress-bar');
  const menu = qs('#mobile-menu');
  const menuToggle = qs('#menu-toggle');
  const navLinks = qsa('[data-nav]');
  const sectionIds = ['inicio', 'sobre', 'habilidades', 'projetos', 'contato'];
  const sections = sectionIds
    .map((id) => document.getElementById(id))
    .filter(Boolean);

  let activeSection = 'inicio';

  function setActive(id) {
    if (activeSection === id) return;
    activeSection = id;

    navLinks.forEach((link) => {
      const isActive = link.dataset.nav === id;
      link.classList.toggle('is-active', isActive);
      if (isActive) {
        link.setAttribute('aria-current', 'location');
      } else {
        link.removeAttribute('aria-current');
      }
    });
  }

  function updateHeader() {
    if (header) header.classList.toggle('is-scrolled', window.scrollY > 12);
  }

  function updateProgress() {
    const scrollable = document.documentElement.scrollHeight - window.innerHeight;
    const progress = scrollable > 0 ? Math.min(Math.max(window.scrollY / scrollable, 0), 1) : 0;

    if (progressBar) progressBar.style.setProperty('--progress', String(progress));
    document.documentElement.style.setProperty('--progress', String(progress));
  }

  function updateActiveSection() {
    const headerHeight = header?.getBoundingClientRect().height || 78;
    const marker = window.scrollY + headerHeight + Math.min(window.innerHeight * 0.28, 220);
    let current = 'inicio';

    sections.forEach((section) => {
      const top = section.getBoundingClientRect().top + window.scrollY;
      if (top <= marker) current = section.id;
    });

    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) {
      current = 'contato';
    }

    setActive(current);
  }

  const onScroll = rafThrottle(() => {
    updateHeader();
    updateProgress();
    updateActiveSection();
  });

  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll, { passive: true });

  const year = qs('#current-year');
  if (year) year.textContent = String(new Date().getFullYear());

  function openMenu() {
    if (!menu || menu.open) return;

    menu.showModal();
    document.body.classList.add('no-scroll');
    menuToggle?.setAttribute('aria-expanded', 'true');
    qs('.mobile-menu__close', menu)?.focus();
  }

  function closeMenu({ returnFocus = true } = {}) {
    if (!menu?.open) return;

    menu.close();
    document.body.classList.remove('no-scroll');
    menuToggle?.setAttribute('aria-expanded', 'false');
    if (returnFocus) menuToggle?.focus();
  }

  menuToggle?.addEventListener('click', openMenu);

  qsa('[data-menu-close], [data-menu-link]', menu || document).forEach((item) => {
    item.addEventListener('click', () => closeMenu({ returnFocus: false }));
  });

  menu?.addEventListener('click', (event) => {
    if (event.target === menu) closeMenu();
  });

  menu?.addEventListener('close', () => {
    document.body.classList.remove('no-scroll');
    menuToggle?.setAttribute('aria-expanded', 'false');
  });

  window.matchMedia('(min-width: 1024px)').addEventListener('change', (event) => {
    if (event.matches && menu?.open) closeMenu({ returnFocus: false });
  });

  updateHeader();
  updateProgress();
  updateActiveSection();
  onScroll();
}
