import { qs } from './utils.js';

let hideTimer = 0;

export function showToast(message, { duration = 4200 } = {}) {
  const toast = qs('#toast');
  if (!toast || !message) return;

  window.clearTimeout(hideTimer);
  toast.textContent = message;
  toast.classList.add('is-visible');

  hideTimer = window.setTimeout(() => {
    toast.classList.remove('is-visible');
  }, duration);
}
