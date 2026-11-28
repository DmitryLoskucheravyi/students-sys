/*
 * Свій скролбар сайту (курсор — у cursor.jsx). Лише на компʼютері з мишею (hover: hover, pointer: fine):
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
