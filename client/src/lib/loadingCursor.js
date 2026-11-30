/*
 * Курсор-спінер на час завантаження: клас is-loading на <html> і кадри spinner-N.svg по колу.
 * Вкладені виклики рахуються: спінер зникає, лише коли завершились усі завантаження.
 */
const FRAMES = 8;
const FRAME_MS = 80;
const HOTSPOT = '16 16';

const frameUrl = (n) => `/cursors/spinner-${n}.svg`;
const cursorValue = (n) => `url('${frameUrl(n)}') ${HOTSPOT}, progress`;

let active = 0;
let timer = 0;
let frame = 0;

// Усі кадри — в кеш одразу, щоб анімація не блимала на першому оберті
if (typeof window !== 'undefined') {
  for (let n = 0; n < FRAMES; n += 1) new Image().src = frameUrl(n);
}

const calm = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

function show() {
  const root = document.documentElement;
  frame = 0;
  root.style.setProperty('--loading-cursor', cursorValue(0));
  root.classList.add('is-loading');
  if (calm()) return;
  timer = window.setInterval(() => {
    frame = (frame + 1) % FRAMES;
    root.style.setProperty('--loading-cursor', cursorValue(frame));
  }, FRAME_MS);
}

function hide() {
  window.clearInterval(timer);
  timer = 0;
  const root = document.documentElement;
  root.classList.remove('is-loading');
  root.style.removeProperty('--loading-cursor');
}

/** Увімкнути спінер. Повертає stop(); повторний виклик stop() нічого не робить. */
export function startLoadingCursor() {
  if (typeof window === 'undefined') return () => {};
  active += 1;
  if (active === 1) show();
  let stopped = false;
  return () => {
    if (stopped) return;
    stopped = true;
    active = Math.max(0, active - 1);
    if (active === 0) hide();
  };
}
