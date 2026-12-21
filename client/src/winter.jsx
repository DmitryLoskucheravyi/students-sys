/*
 * Зимовий декор кабінету: сніг, бурульки, сніжні шапки на картках і ялинка (стилі — winter.css).
 * Вмикається сам за датою (season.js).
 * Лише прикраса: сховано від скрінрідерів, кліки проходять крізь.
 */
import './winter.css';

// Сталі «випадкові» сніжинки: ліворуч %, розмір px, тривалість с, знос убік px
const FLAKES = [
  [6, 5, 13, 14], [17, 12, 19, -18], [27, 4, 11, 10], [38, 6, 15, -12], [49, 14, 21, 20], [58, 4, 12, -10],
  [67, 6, 16, 16], [76, 11, 18, -16], [85, 5, 13, 12], [94, 7, 17, -14], [12, 6, 17, 18], [44, 5, 14, -16],
];
const ARMS = 'M12 2v20M3.300 7l17.400 10M20.700 7L3.300 17M9.500 3.500L12 6l2.500-2.500M9.500 20.500L12 18l2.500 2.500';

/** Шар снігу на весь батьківський блок. Дрібні сніжинки — крапки, великі — з променями. */
export function Snow({ className = '', count = FLAKES.length }) {
  return (
    <div className={`snow ${className}`} aria-hidden="true">
      {FLAKES.slice(0, count).map(([left, size, time, drift], i) => (
        <i key={i} className={size > 9 ? 'is-star' : undefined}
          style={{ left: `${left}%`, width: size, height: size, '--time': `${time}s`, '--drift': `${drift}px`, '--at': ((i * 37) % 100) / 100 }}>
          {size > 9 && <svg viewBox="0 0 24 24"><path d={ARMS} /></svg>}
        </i>
      ))}
    </div>
  );
}

export const Icicles = () => <div className="icicles" aria-hidden="true" />;

const LIGHTS = [[36, 39, '#ffd43b'], [27, 47, '#ff813e'], [42, 58, '#ff8fab'], [24, 66, '#7cc6ff'], [36, 71, '#ffd43b'], [19, 86, '#ff813e'], [33, 91, '#ff8fab'], [47, 84, '#7cc6ff']];

/** Ялинка зі снігом на гілках і вогниками, що по черзі блимають. */
export function Tree({ className = '' }) {
  return (
    <svg className={`tree ${className}`} viewBox="0 0 64 112" aria-hidden="true">
      <ellipse cx="32" cy="107" rx="27" ry="5" fill="#e6f0fc" />
      <rect x="27" y="94" width="10" height="13" rx="2" fill="#8a5a3b" />
      <path d="M32 54L57 92q2 4-3 4H10q-5 0-3-4z" fill="#1f7f4c" />
      <path d="M32 34l20 34q2 4-3 4H15q-5 0-3-4z" fill="#27935a" />
      <path d="M32 14l15 29q2 4-3 4H20q-5 0-3-4z" fill="#32a869" />
      <path d="M32 14l6.500 12.600q-3 3.400-6.500.4-3.500 3-6.500-.4zM16 45q-1 2 4 2h7q-5-1-7-6zM11 70q-1 2 4 2h8q-6-1-8-7zM53 85l4 7q2 4-3 4h-9q7-3 8-11z" fill="#fff" />
      {LIGHTS.map(([cx, cy, fill], i) => <circle key={i} className="tree-light" cx={cx} cy={cy} r="2.600" fill={fill} style={{ '--k': i }} />)}
      <path d="M32 3l2.900 5.900 6.500.9-4.700 4.600 1.100 6.400L32 17.700l-5.800 3.100 1.100-6.400-4.700-4.600 6.500-.9z" fill="#ffd43b" />
    </svg>
  );
}
