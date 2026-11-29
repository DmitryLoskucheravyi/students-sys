/*
 * Свій курсор: стрілка-вказівник із контуром; над кнопкою, посиланням, полем чи вкладкою вона пружно,
 * як крапля, перетікає в руку з пальцем. Мишка стоїть над клікабельним ≥0.5 с — рука показує натиск.
 * Натиснуто ×0.8; завантаження — пульсує.
 * Завантаження вмикає useCursor().setLoading(true/false) і саме — на мить під час переходу між сторінками.
 * Лише на пристроях з мишею; на дотикових курсор не рендериться. Стилі — у site.css (.inv-cursor).
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation } from 'react-router-dom';

const BIG = 75;            // px: розмір полотна курсора
const DWELL_MS = 500;      // стільки мишка має стояти над клікабельним, щоб рука «натиснула»
const LERP = 1;            // стрілка — точно під мишею, без запізнення
/** Над чим стрілка стає рукою: кнопки, посилання, поля, вкладки, перемикачі */
const HOVER = 'a[href], button, [role="button"], [role="tab"], [role="radio"], input:not([type="hidden"]), textarea, select, label, summary, [contenteditable="true"]';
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

/** Рука з пальцем-вказівником; кінчик пальця — у (0, 0), тобто там, де стрілка миші. */
function Hand(props) {
  return (
    <g transform="scale(1.15)" {...props}>
      <rect x="-3.5" y="0" width="7" height="22" rx="3.5" />
      <rect x="3" y="8.5" width="6.5" height="14" rx="3.25" />
      <rect x="9" y="10.5" width="6.5" height="13" rx="3.25" />
      <rect x="15" y="13" width="6" height="11" rx="3" />
      <rect x="-3.5" y="16" width="25" height="15" rx="6" />
      <rect x="-12" y="15" width="12" height="6.5" rx="3.25" transform="rotate(38 -4 18)" />
      <rect x="0" y="29.5" width="18.5" height="7" rx="2.5" />
    </g>
  );
}
/** Проміжки між пальцями й манжетом, щоб рука читалась чітко */
const HAND_GAPS = 'M3.4 11v8M9.4 13v7.5M15.3 15.5v6.5M1 30h16.5';
const VIEW = `${-BIG / 2} ${-BIG / 2} ${BIG} ${BIG}`;

export function InvertCursor() {
  const { loading } = useCursor();
  const [enabled, setEnabled] = useState(false);
  const outer = useRef(null);
  const scaler = useRef(null);
  const dot = useRef(null);

  // Лише пристрої з мишею; на дотикових — нічого
  useEffect(() => {
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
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

    let dwell = 0;
    const applyScale = () => {
      if (scaler.current) scaler.current.style.transform = `scale(${down ? 0.8 : 1})`;
      dot.current?.classList.toggle('is-hand', hover);
    };
    /** Рука над клікабельним: після паузи в DWELL_MS — анімація натиску, будь-який рух її скидає. */
    const restartDwell = () => {
      clearTimeout(dwell);
      dot.current?.classList.remove('is-tap');
      if (hover && !down) dwell = setTimeout(() => dot.current?.classList.add('is-tap'), DWELL_MS);
    };
    const loop = () => {
      cur.x += (pos.x - cur.x) * LERP;
      cur.y += (pos.y - cur.y) * LERP;
      if (outer.current) outer.current.style.transform = `translate3d(${cur.x - BIG / 2}px, ${cur.y - BIG / 2}px, 0)`;
      raf = Math.abs(pos.x - cur.x) + Math.abs(pos.y - cur.y) > 0.1 ? requestAnimationFrame(loop) : 0;
    };
    /** Збільшене лише над клікабельним (вимкнене — не рахується). Те саме і після руху, і після гортання чи кліку. */
    const evaluate = (t) => {
      const ctl = t?.closest(HOVER);
      const h = Boolean(ctl && !ctl.matches(':disabled, [aria-disabled="true"]'));
      if (h !== hover) { hover = h; applyScale(); restartDwell(); }
    };
    const show = (on) => { outer.current?.classList.toggle('is-shown', on); if (!on) seen = false; };
    const onMove = (e) => {
      if (e.pointerType === 'touch') return; // дотик на гібридному ноутбуці — системна поведінка
      pos.x = e.clientX; pos.y = e.clientY;
      if (!seen) { cur.x = pos.x; cur.y = pos.y; seen = true; show(true); }
      evaluate(e.target instanceof Element ? e.target : null);
      restartDwell();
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
        evaluate(t);
      });
    };
    const onDown = (e) => { if (e.pointerType === 'touch') return; down = true; applyScale(); restartDwell(); };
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
      clearTimeout(dwell);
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
        <div ref={dot} className={`inv-cursor-dot ${loading ? 'is-loading' : ''}`}>
          <svg className="inv-cursor-crisp" viewBox={VIEW}>
            <path className="inv-cursor-arrow" d="M0 0 L0 22 L5.6 16.9 L9.6 25.6 L13.2 24 L9.3 15.6 L16.6 15.6 Z" fill="#fff" stroke="#17151e" strokeWidth="1.7" strokeLinejoin="round" />
            {/* рука з контуром: спершу обвідка всіх шматків, поверх — заливка, тож лишається лише зовнішній контур */}
            <g className="inv-cursor-hand"><g className="inv-cursor-tapper" strokeLinecap="round" strokeLinejoin="round">
              <Hand fill="#17151e" stroke="#17151e" strokeWidth="2.6" />
              <Hand fill="#fff" />
              <path d={HAND_GAPS} transform="scale(1.15)" fill="none" stroke="#17151e" strokeWidth="1.3" />
            </g></g>
          </svg>
        </div>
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
