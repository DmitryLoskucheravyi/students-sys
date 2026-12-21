import { useLayoutEffect, useRef } from 'react';
import SantaHat from './SantaHat.jsx';

/**
 * Логотип Be Smart School, що збирається при появі: BS, букви виїжджають, BE встає вертикально,
 * School виїжджає з-під Smart. Анімацію й розміри задає .bs-logo у styles.css; className додає варіант.
 *
 * Положення вертикального BE в CSS заміряне для Unbounded. На сайті інший шрифт (Rubik Mono One),
 * а браузер може й не завантажити шрифт (блокувальник, режим блокування в iOS): тоді BE з'їжджає.
 * Тож міряємо контури букв у шрифті, який реально стоїть, і рахуємо масштаб і зсув так, щоб BE
 * займало рівно висоту великих літер від верху Smart до низу School, а проміжок до Smart був сталим.
 */
const GAP = 0.44; // проміжок між BE і Smart, у частках висоти великої літери
const ROW_GAP = 0.3; // gap між BE і стовпчиком у .bs-logo, em

function measureLogo(el) {
  const cs = getComputedStyle(el);
  const ctx = document.createElement('canvas').getContext('2d');
  if (!ctx) return null;
  const U = 100; // міряємо на 100 px, далі ділимо, щоб отримати em
  ctx.font = `${cs.fontWeight} ${U}px ${cs.fontFamily}`;
  const ls = (parseFloat(cs.letterSpacing) || 0) / parseFloat(cs.fontSize) * U;
  const b = ctx.measureText('B');
  const e = ctx.measureText('E');
  const s = ctx.measureText('S');
  if (!b.width || !e.width || !s.actualBoundingBoxAscent || !b.fontBoundingBoxAscent) return null;
  // Рядок має висоту 1em (line-height: 1): базова лінія — посередині вмісту шрифту
  const baseline = (U - (b.fontBoundingBoxAscent + b.fontBoundingBoxDescent)) / 2 + b.fontBoundingBoxAscent;
  // Контур «BE» у рядок: по горизонталі від лівого краю B до правого краю E, по вертикалі — великі літери
  const x0 = -b.actualBoundingBoxLeft;
  const x1 = b.width + ls + e.actualBoundingBoxRight;
  const y0 = baseline - Math.max(b.actualBoundingBoxAscent, e.actualBoundingBoxAscent);
  const y1 = baseline + Math.max(b.actualBoundingBoxDescent, e.actualBoundingBoxDescent, 0);
  // Ціль: від верху великих літер Smart до низу великих літер School
  const top = baseline - s.actualBoundingBoxAscent;
  const bottom = U + baseline + Math.max(s.actualBoundingBoxDescent, 0);
  const scale = (bottom - top) / (x1 - x0);
  // Після повороту на -90° навколо лівого верхнього кута точка (x, y) стає (s·y, -s·x)
  const tx = -scale * y0; // лівий край контуру — на лівому краї лого
  const ty = bottom + scale * x0; // початок B — на низу School
  const inkRight = scale * (y1 - y0);
  const advance = b.width + e.width + 2 * ls; // ширина .bs-be-in у рядок, до повороту
  const stackInk = -s.actualBoundingBoxLeft; // відступ контуру S від краю стовпчика
  const room = inkRight + GAP * s.actualBoundingBoxAscent - ROW_GAP * U - stackInk - advance;
  const em = (v) => `${(v / U).toFixed(4)}em`;
  const vals = [scale, tx, ty, room];
  if (!vals.every(Number.isFinite) || scale <= 0) return null;
  return { '--be-s': scale.toFixed(4), '--be-x': em(tx), '--be-y': em(ty), '--be-room': em(room), '--be-w': em(inkRight), '--be-top': em(top) };
}

export default function BsLogo({ className = '' }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    let alive = true;
    const fit = () => {
      if (!alive) return;
      const vars = measureLogo(el);
      if (vars) for (const [k, v] of Object.entries(vars)) el.style.setProperty(k, v);
    };
    fit();
    document.fonts?.ready.then(fit);
    return () => { alive = false; };
  }, []);
  return (
    <p ref={ref} className={`bs-logo ${className}`} role="img" aria-label="Be Smart School">
      <span className="bs-be" aria-hidden="true">
        <span className="bs-word bs-be-in"><b>B</b><span className="bs-tail"><span>E</span></span></span>
        <SantaHat />
      </span>
      <span className="bs-stack" aria-hidden="true">
        <span className="bs-word"><b>S</b><span className="bs-tail"><span>mart</span></span></span>
        <span className="bs-under"><span>School</span></span>
      </span>
    </p>
  );
}
