import {
  hasFinePointer,
  prefersReducedMotion,
  qs,
  qsa,
  rafThrottle,
} from './utils.js';

function initReveal() {
  const elements = qsa('[data-reveal]');
  const reducedMotion = prefersReducedMotion();

  elements.forEach((element) => {
    const delay = Number(element.dataset.revealDelay) || 0;
    if (delay) element.style.setProperty('--reveal-delay', `${delay}ms`);
  });

  if (reducedMotion || !('IntersectionObserver' in window)) {
    elements.forEach((element) => element.classList.add('is-visible'));
    return;
  }

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      });
    },
    { rootMargin: '0px 0px -7% 0px', threshold: 0.08 },
  );

  elements.forEach((element) => observer.observe(element));
}

function initParticles() {
  const canvas = qs('#particles');
  if (!canvas || prefersReducedMotion()) return;

  const context = canvas.getContext('2d');
  if (!context) return;

  let width = 0;
  let height = 0;
  let particles = [];
  let frame = 0;
  let lastFrame = 0;
  let running = true;

  function createParticles() {
    const count = Math.max(20, Math.min(62, Math.round((width * height) / 26000)));
    particles = Array.from({ length: count }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.12,
      vy: (Math.random() - 0.5) * 0.12,
      radius: Math.random() * 1.4 + 0.45,
      alpha: Math.random() * 0.38 + 0.16,
      cyan: Math.random() > 0.45,
    }));
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    createParticles();
  }

  function draw(now) {
    if (!running) return;

    if (now - lastFrame < 32) {
      frame = window.requestAnimationFrame(draw);
      return;
    }
    lastFrame = now;

    context.clearRect(0, 0, width, height);

    particles.forEach((particle) => {
      particle.x += particle.vx;
      particle.y += particle.vy;

      if (particle.x < -8) particle.x = width + 8;
      if (particle.x > width + 8) particle.x = -8;
      if (particle.y < -8) particle.y = height + 8;
      if (particle.y > height + 8) particle.y = -8;

      context.beginPath();
      context.arc(particle.x, particle.y, particle.radius, 0, Math.PI * 2);
      context.fillStyle = particle.cyan
        ? `rgba(0, 217, 255, ${particle.alpha})`
        : `rgba(83, 149, 255, ${particle.alpha * 0.8})`;
      context.fill();
    });

    for (let index = 0; index < particles.length; index += 1) {
      for (let otherIndex = index + 1; otherIndex < particles.length; otherIndex += 1) {
        const first = particles[index];
        const second = particles[otherIndex];
        const dx = first.x - second.x;
        const dy = first.y - second.y;
        const distance = Math.hypot(dx, dy);

        if (distance > 112) continue;

        context.beginPath();
        context.moveTo(first.x, first.y);
        context.lineTo(second.x, second.y);
        context.strokeStyle = `rgba(77, 163, 255, ${(1 - distance / 112) * 0.1})`;
        context.lineWidth = 0.6;
        context.stroke();
      }
    }

    frame = window.requestAnimationFrame(draw);
  }

  function start() {
    if (running) return;
    running = true;
    frame = window.requestAnimationFrame(draw);
  }

  function stop() {
    running = false;
    window.cancelAnimationFrame(frame);
  }

  const handleResize = rafThrottle(resize);
  window.addEventListener('resize', handleResize, { passive: true });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      stop();
    } else {
      start();
    }
  });

  resize();
  start();
}

function initCursor() {
  if (!hasFinePointer() || prefersReducedMotion()) return;

  const cursor = qs('#cursor');
  const dot = qs('#cursor-dot');
  if (!cursor || !dot) return;

  document.body.classList.add('has-custom-cursor');

  let targetX = window.innerWidth / 2;
  let targetY = window.innerHeight / 2;
  let cursorX = targetX;
  let cursorY = targetY;
  let frame = 0;
  let visible = false;

  function animate() {
    cursorX += (targetX - cursorX) * 0.2;
    cursorY += (targetY - cursorY) * 0.2;
    cursor.style.transform = `translate3d(${cursorX}px, ${cursorY}px, 0)`;

    const remaining = Math.abs(targetX - cursorX) + Math.abs(targetY - cursorY);
    if (remaining > 0.15) {
      frame = window.requestAnimationFrame(animate);
    } else {
      frame = 0;
    }
  }

  function show() {
    if (visible) return;
    visible = true;
    cursor.classList.add('is-visible');
    dot.classList.add('is-visible');
  }

  function hide() {
    visible = false;
    cursor.classList.remove('is-visible');
    dot.classList.remove('is-visible');
  }

  document.addEventListener(
    'pointermove',
    (event) => {
      if (event.pointerType !== 'mouse' && event.pointerType !== 'pen') return;

      targetX = event.clientX;
      targetY = event.clientY;
      dot.style.transform = `translate3d(${targetX}px, ${targetY}px, 0)`;
      show();

      if (!frame) frame = window.requestAnimationFrame(animate);
    },
    { passive: true },
  );

  document.addEventListener('pointerover', (event) => {
    const target = event.target;
    const textField = target.closest?.('input, textarea, select');
    const interactive = target.closest?.(
      'a, button, [role="button"], .project-card, .lang-filter, .contact-card, .footer-social, .icon-button',
    );

    cursor.classList.toggle('is-hovering', Boolean(interactive) && !textField);
    cursor.classList.toggle('is-hidden', Boolean(textField));
    dot.classList.toggle('is-hidden', Boolean(textField));
  });

  document.addEventListener('pointerdown', () => cursor.classList.add('is-down'));
  document.addEventListener('pointerup', () => cursor.classList.remove('is-down'));
  document.documentElement.addEventListener('mouseleave', hide);
  window.addEventListener('blur', hide);
  window.addEventListener('focus', show);
}

function initTilt() {
  if (!hasFinePointer() || prefersReducedMotion()) return;

  const element = qs('[data-tilt]');
  const surface = element?.closest('.hero__visual');
  if (!element || !surface) return;

  surface.addEventListener(
    'pointermove',
    (event) => {
      if (event.pointerType !== 'mouse') return;

      const rect = surface.getBoundingClientRect();
      const x = (event.clientX - rect.left) / rect.width - 0.5;
      const y = (event.clientY - rect.top) / rect.height - 0.5;

      element.style.transform = `rotateX(${(-y * 5).toFixed(2)}deg) rotateY(${(x * 7).toFixed(2)}deg)`;
    },
    { passive: true },
  );

  surface.addEventListener('pointerleave', () => {
    element.style.transform = '';
  });
}

function initSpotlight() {
  if (prefersReducedMotion()) return;

  document.addEventListener(
    'pointermove',
    (event) => {
      const element = event.target.closest?.('.spotlight');
      if (!element) return;

      const rect = element.getBoundingClientRect();
      element.style.setProperty('--mx', `${event.clientX - rect.left}px`);
      element.style.setProperty('--my', `${event.clientY - rect.top}px`);
    },
    { passive: true },
  );
}

export function initAnimations() {
  initReveal();
  initParticles();
  initCursor();
  initTilt();
  initSpotlight();
}
