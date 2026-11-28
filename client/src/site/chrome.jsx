/*
 * Свій скролбар і свій курсор сайту. Лише на компʼютері з мишею (hover: hover, pointer: fine):
 * на телефонах і планшетах лишаються системні. Обидва — лише прикраса: гортання й кліки працюють як завжди.
 */
import { useEffect, useRef } from 'react';

const finePointer = () => typeof window !== 'undefined' && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
const calm = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ───────── Скролбар поверх сайту ───────── */

const SCROLL_HIDE = 1100; // мс після гортання, коли повзунок ховається
const MIN_THUMB = 48;

/**
 * Системний скролбар схований (сайт прилягає до правого краю), натомість тонкий повзунок лежить поверх сторінки.
 * Зʼявляється під час гортання і коли курсор біля правого краю; його можна тягнути.
 */
export function OverlayScrollbar() {
  const track = useRef(null);
  const thumb = useRef(null);
  useEffect(() => {
    if (!finePointer()) return undefined;
    const root = document.documentElement;
    root.classList.add('has-overlay-scroll');
    let hideTimer = 0;
    let drag = null;
    let raf = 0;

    const metrics = () => {
      const view = window.innerHeight;
      const full = root.scrollHeight;
      const size = Math.max(MIN_THUMB, (view / full) * view);
      const max = Math.max(1, full - view);
      return { view, full, size, max, room: view - size };
    };
    const paint = () => {
      raf = 0;
      const m = metrics();
      const el = thumb.current;
      const tr = track.current;
      if (!el || !tr) return;
      tr.hidden = m.full <= m.view + 1; // сторінка без прокрутки — повзунка немає
      el.style.height = `${m.size}px`;
      el.style.transform = `translateY(${(window.scrollY / m.max) * m.room}px)`;
    };
    const request = () => { if (!raf) raf = requestAnimationFrame(paint); };
    const show = () => {
      track.current?.classList.add('is-on');
      clearTimeout(hideTimer);
      hideTimer = setTimeout(() => { if (!drag) track.current?.classList.remove('is-on'); }, SCROLL_HIDE);
    };
    const onScroll = () => { request(); show(); };
    const onMove = (e) => {
      if (drag) {
        const m = metrics();
        window.scrollTo({ top: drag.top + ((e.clientY - drag.y) / Math.max(1, m.room)) * m.max });
        return;
      }
      if (window.innerWidth - e.clientX < 24) show();
    };
    const onDown = (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      drag = { y: e.clientY, top: window.scrollY };
      track.current?.classList.add('is-drag');
    };
    const onTrackDown = (e) => {
      if (e.target === thumb.current || e.button !== 0) return;
      // Клік по доріжці: сторінка на екран у бік кліку
      const r = thumb.current.getBoundingClientRect();
      window.scrollBy({ top: (e.clientY < r.top ? -1 : 1) * window.innerHeight * 0.9, behavior: calm() ? 'auto' : 'smooth' });
    };
    const onUp = () => {
      if (!drag) return;
      drag = null;
      track.current?.classList.remove('is-drag');
      show();
    };

    const ro = new ResizeObserver(request);
    ro.observe(document.body);
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', request);
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onUp);
    thumb.current?.addEventListener('pointerdown', onDown);
    track.current?.addEventListener('pointerdown', onTrackDown);
    paint();
    return () => {
      root.classList.remove('has-overlay-scroll');
      ro.disconnect();
      cancelAnimationFrame(raf);
      clearTimeout(hideTimer);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', request);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, []);
  // Для читачів екрана й клавіатури нічого не змінюється: це лише візуальний індикатор
  return (
    <div className="s-scroll" ref={track} aria-hidden="true" hidden>
      <div className="s-scroll-thumb" ref={thumb} />
    </div>
  );
}

/* ───────── Курсор ───────── */

/** Що вважаємо інтерактивним: курсор над ним збільшується. */
const INTERACTIVE = 'a[href], button:not(:disabled), [role="button"], [role="tab"], label, select, summary, .cc, input[type="checkbox"], input[type="radio"]';
/** Поля вводу: тут свій курсор ховається, лишається звичний текстовий. */
const TEXT = 'input:not([type="checkbox"]):not([type="radio"]):not([type="range"]):not([type="button"]):not([type="submit"]), textarea, [contenteditable="true"]';
/** Ознаки завантаження: кнопка «зайнята» або щось вантажиться. */
const BUSY = '[aria-busy="true"], .is-busy, .btn-spin';

/**
 * Свій курсор: точка точно під мишею й кільце, що м'яко її наздоганяє.
 * Стани: звичайний; над кнопкою чи посиланням — кільце більше й залите; натиснуто — менше;
 * завантаження (сторінка чи кнопка зайняті) — кільце крутиться; над полем вводу — системний текстовий курсор.
 */
export function CustomCursor() {
  const dot = useRef(null);
  const ring = useRef(null);
  useEffect(() => {
    if (!finePointer()) return undefined;
    const root = document.documentElement;
    root.classList.add('has-cursor');
    const pos = { x: -100, y: -100 };
    const lag = { x: -100, y: -100 };
    let raf = 0;
    let shown = false;
    let pending = 0; // скільки запитів зараз у дорозі

    const set = (cls, on) => ring.current?.parentElement.classList.toggle(cls, on);
    const loop = () => {
      const k = calm() ? 1 : 0.22;
      lag.x += (pos.x - lag.x) * k;
      lag.y += (pos.y - lag.y) * k;
      if (dot.current) dot.current.style.transform = `translate3d(${pos.x}px, ${pos.y}px, 0)`;
      if (ring.current) ring.current.style.transform = `translate3d(${lag.x}px, ${lag.y}px, 0)`;
      raf = Math.abs(pos.x - lag.x) + Math.abs(pos.y - lag.y) > 0.1 ? requestAnimationFrame(loop) : 0;
    };
    const kick = () => { if (!raf) raf = requestAnimationFrame(loop); };
    const onMove = (e) => {
      pos.x = e.clientX; pos.y = e.clientY;
      if (!shown) { lag.x = pos.x; lag.y = pos.y; shown = true; set('is-shown', true); }
      const t = e.target instanceof Element ? e.target : null;
      set('is-text', Boolean(t?.closest(TEXT)));
      set('is-hover', Boolean(t?.closest(INTERACTIVE)) && !t?.closest(TEXT));
      kick();
    };
    const onDown = () => set('is-down', true);
    const onUp = () => set('is-down', false);
    const onLeave = (e) => { if (!e.relatedTarget) { shown = false; set('is-shown', false); } };
    const busyCheck = () => set('is-loading', pending > 0 || document.readyState !== 'complete' || Boolean(document.querySelector(BUSY)));

    // Запити сайту: поки вони в дорозі довше за мить — курсор показує завантаження
    const realFetch = window.fetch;
    window.fetch = (...args) => {
      // Короткі запити не мерехтять: завантаження показуємо, лише якщо запит довший за 250 мс
      let fired = false;
      const t = setTimeout(() => { fired = true; pending += 1; busyCheck(); }, 250);
      return realFetch.apply(window, args).finally(() => {
        clearTimeout(t);
        if (fired) { pending -= 1; busyCheck(); }
      });
    };
    const busyTimer = setInterval(busyCheck, 200);

    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('pointerup', onUp);
    document.addEventListener('pointerout', onLeave);
    return () => {
      root.classList.remove('has-cursor');
      cancelAnimationFrame(raf);
      clearInterval(busyTimer);
      window.fetch = realFetch;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
      document.removeEventListener('pointerout', onLeave);
    };
  }, []);
  return (
    <div className="s-cursor" aria-hidden="true">
      <div className="s-cursor-ring" ref={ring}><span /></div>
      <div className="s-cursor-dot" ref={dot}><span /></div>
    </div>
  );
}
