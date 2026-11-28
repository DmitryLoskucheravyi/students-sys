/*
 * Курсор «Інверсія»: коло, що інвертує кольори під собою (backdrop-filter: invert(1); якщо не підтримується —
 * біле коло з mix-blend-mode: difference). Інвертує фон і все, з чим можна взаємодіяти.
 * Над звичайним текстом і декоративними іконками чи картинками не інвертує: тоді це прозоре кільце.
 * Розміри: звичайний ≈33 px, над кнопкою, посиланням, полем чи вкладкою 75 px; натиснуто ×0.8; завантаження — пульсує.
 * Завантаження вмикає useCursor().setLoading(true/false) і саме — на мить під час переходу між сторінками.
 * Лише на пристроях з мишею; на дотикових курсор не рендериться. Стилі — у site.css (.inv-cursor).
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';

const BIG = 75;            // px: коло над інтерактивним; звичайне — ≈33 px через scale
const SMALL_SCALE = (40 / 1.2) / BIG;
const LERP = 0.25;         // згладжування руху
/** Над чим коло більшає (75 px): кнопки, посилання, поля, вкладки, перемикачі */
const HOVER = 'a[href], button, [role="button"], [role="tab"], [role="radio"], input:not([type="hidden"]), textarea, select, label, summary, [contenteditable="true"]';
/** З чим можна взаємодіяти: тут інверсія лишається, навіть над текстом кнопки чи поля */
const INTERACTIVE = 'a[href], button, [role="button"], [role="tab"], input, textarea, select, label, summary, [contenteditable="true"]';
/** Декоративне на фоні: іконки, картинки, 3D-сцени — над ними не інвертуємо */
const DECOR = 'svg, img, canvas, video, picture, [aria-hidden="true"]';

/** Чи під точкою справді літери (а не порожнє місце абзацу між рядками чи праворуч від тексту). */
function overText(x, y) {
  let node = null;
  let offset = 0;
  if (document.caretPositionFromPoint) {
    const p = document.caretPositionFromPoint(x, y);
    if (p) { node = p.offsetNode; offset = p.offset; }
  } else if (document.caretRangeFromPoint) {
    const r = document.caretRangeFromPoint(x, y);
    if (r) { node = r.startContainer; offset = r.startOffset; }
  }
  if (!node || node.nodeType !== Node.TEXT_NODE || !node.data.trim()) return false;
  const range = document.createRange();
  // Символ під точкою може бути зліва або справа від каретки: перевіряємо обидва
  for (const start of [offset - 1, offset]) {
    if (start < 0 || start >= node.data.length) continue;
    range.setStart(node, start);
    range.setEnd(node, start + 1);
    for (const rect of range.getClientRects()) {
      if (x >= rect.left - 1 && x <= rect.right + 1 && y >= rect.top && y <= rect.bottom) return true;
    }
  }
  return false;
}
/**
 * Підпис-плашка (бейдж, мітка, чип): маленький неінтерактивний елемент з власним тлом і текстом.
 * Над ним коло не інвертує цілком — і над літерами, і над відступами плашки, щоб стан не блимав.
 */
function isBadge(t) {
  for (let el = t, i = 0; el && el !== document.body && i < 3; el = el.parentElement, i += 1) {
    const r = el.getBoundingClientRect();
    if (r.height > 64 || r.width > 360) return false;
    const cs = getComputedStyle(el);
    const bg = cs.backgroundColor;
    const filled = bg && bg !== 'transparent' && !/rgba\([^)]*,\s*0\)$/.test(bg);
    if (filled && el.textContent.trim()) return true;
  }
  return false;
}
const NAV_LOADING_MS = 450;

const CursorCtx = createContext({ loading: false, setLoading: () => {} });

/** Контекст курсора: стан завантаження для всього сайту. */
export function CursorProvider({ children }) {
  const [count, setCount] = useState(0);
  // Лічильник, а не прапорець: кілька незалежних завантажень не вимикають одне одного
  const setLoading = useCallback((on) => setCount((n) => Math.max(0, n + (on ? 1 : -1))), []);
  const value = useMemo(() => ({ loading: count > 0, setLoading }), [count, setLoading]);
  return <CursorCtx.Provider value={value}>{children}</CursorCtx.Provider>;
}

/** useCursor().setLoading(true) — курсор пульсує; setLoading(false) — перестає. */
export const useCursor = () => useContext(CursorCtx);

/** Під час переходу між сторінками курсор коротко пульсує. */
function NavLoading() {
  const { pathname } = useLocation();
  const { setLoading } = useCursor();
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return undefined; }
    let on = true;
    setLoading(true);
    const stop = () => { if (on) { on = false; setLoading(false); } };
    const t = setTimeout(stop, NAV_LOADING_MS);
    return () => { clearTimeout(t); stop(); };
  }, [pathname, setLoading]);
  return null;
}

export function InvertCursor() {
  const { loading } = useCursor();
  const [enabled, setEnabled] = useState(false);
  const [fallback, setFallback] = useState(false);
  const outer = useRef(null);
  const scaler = useRef(null);
  const dot = useRef(null);

  // Лише пристрої з мишею; на дотикових — нічого
  useEffect(() => {
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    setFallback(!(window.CSS?.supports?.('backdrop-filter', 'invert(1)') || window.CSS?.supports?.('-webkit-backdrop-filter', 'invert(1)')));
    setEnabled(true);
  }, []);

  useEffect(() => {
    if (!enabled) return undefined;
    const root = document.documentElement;
    root.classList.add('has-custom-cursor');
    const pos = { x: -200, y: -200 };
    const cur = { x: -200, y: -200 };
    let raf = 0;
    let seen = false;
    let hover = false;
    let down = false;

    const applyScale = () => {
      const s = (hover ? 1 : SMALL_SCALE) * (down ? 0.8 : 1);
      if (scaler.current) scaler.current.style.transform = `scale(${s})`;
    };
    const loop = () => {
      cur.x += (pos.x - cur.x) * LERP;
      cur.y += (pos.y - cur.y) * LERP;
      if (outer.current) outer.current.style.transform = `translate3d(${cur.x - BIG / 2}px, ${cur.y - BIG / 2}px, 0)`;
      raf = Math.abs(pos.x - cur.x) + Math.abs(pos.y - cur.y) > 0.1 ? requestAnimationFrame(loop) : 0;
    };
    /** Стан під точкою: збільшене чи ні, інвертує чи ні. Той самий розрахунок і після руху, і після гортання чи кліку. */
    const evaluate = (t, x, y) => {
      // Вимкнене (disabled) — не кнопка: не збільшуємо і поводимось як зі звичайним вмістом
      const ctl = t?.closest(INTERACTIVE);
      const live = ctl && !ctl.matches(':disabled, [aria-disabled="true"]') ? ctl : null;
      const h = Boolean(live && live.matches(HOVER));
      if (h !== hover) { hover = h; applyScale(); }
      // Інверсія: фон і інтерактивне — так; звичайний текст, підписи-плашки і декоративні іконки — ні
      const plain = !live && (Boolean(t?.closest(DECOR)) || isBadge(t) || overText(x, y));
      dot.current?.classList.toggle('is-plain', plain);
    };
    const show = (on) => { outer.current?.classList.toggle('is-shown', on); if (!on) seen = false; };
    const onMove = (e) => {
      if (e.pointerType === 'touch') return; // дотик на гібридному ноутбуці — системна поведінка
      pos.x = e.clientX; pos.y = e.clientY;
      if (!seen) { cur.x = pos.x; cur.y = pos.y; seen = true; show(true); }
      evaluate(e.target instanceof Element ? e.target : null, e.clientX, e.clientY);
      if (!raf) raf = requestAnimationFrame(loop);
    };
    // Під нерухомою мишею змінився вміст (гортання, відкрилось вікно, перемкнулась вкладка) — перерахувати стан
    let recheckRaf = 0;
    const recheck = () => {
      if (!seen || recheckRaf) return;
      recheckRaf = requestAnimationFrame(() => {
        recheckRaf = 0;
        const t = document.elementFromPoint(pos.x, pos.y);
        if (t?.tagName === 'IFRAME') { show(false); return; }
        evaluate(t, pos.x, pos.y);
      });
    };
    const onDown = (e) => { if (e.pointerType === 'touch') return; down = true; applyScale(); };
    const onUp = () => { if (down) { down = false; applyScale(); } setTimeout(recheck, 60); };
    const reset = () => { if (down) { down = false; applyScale(); } };
    // Мишка вийшла за вікно або в iframe (там курсор системний) — ховаємо; повернулась — показуємо (onMove)
    const onOut = (e) => { if (!e.relatedTarget || e.relatedTarget.tagName === 'IFRAME') show(false); };
    const mo = new MutationObserver((list) => { if (list.some((m) => !outer.current?.contains(m.target))) recheck(); });
    mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'open', 'disabled', 'hidden'] });

    applyScale();
    document.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('pointerup', onUp);
    document.addEventListener('pointerout', onOut);
    document.addEventListener('pointercancel', reset);
    window.addEventListener('blur', reset);
    window.addEventListener('scroll', recheck, { passive: true, capture: true });
    return () => {
      mo.disconnect();
      cancelAnimationFrame(recheckRaf);
      document.removeEventListener('pointercancel', reset);
      window.removeEventListener('blur', reset);
      window.removeEventListener('scroll', recheck, { capture: true });
      root.classList.remove('has-custom-cursor');
      cancelAnimationFrame(raf);
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('pointerup', onUp);
      document.removeEventListener('pointerout', onOut);
    };
  }, [enabled]);

  if (!enabled) return null;
  return createPortal(
    <div ref={outer} className="inv-cursor" aria-hidden="true">
      <div ref={scaler} className="inv-cursor-scale">
        <div ref={dot} className={`inv-cursor-dot ${fallback ? 'is-fallback' : ''} ${loading ? 'is-loading' : ''}`} />
      </div>
    </div>,
    document.body,
  );
}

/** Усе разом: провайдер, автоматичне завантаження на переходах і сам курсор. Ставити всередині роутера. */
export function CursorRoot({ children }) {
  return (
    <CursorProvider>
      <NavLoading />
      {children}
      <InvertCursor />
    </CursorProvider>
  );
}
