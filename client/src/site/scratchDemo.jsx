/*
 * «Склади програму з блоків» у дусі Scratch: блоки додаються кліком, котик виконує програму на сцені.
 * Анімація — власна (requestAnimationFrame, трансформації через ref), без перерендеру React на кожен кадр.
 * Як у Scratch: котик не виходить за край сцени (упирається), обертається лише ліворуч-праворуч,
 * а куди він іде, показує стрілка поруч.
 */
import { useEffect, useRef, useState } from 'react';
import { Button } from '../ui.jsx';
import { prefersCalm } from './motion.jsx';

export const BLOCKS = [
  { id: 'move', label: 'іти 40 кроків', color: '#4c97ff' },
  { id: 'turn', label: 'поворот ↻ 90°', color: '#4c97ff' },
  { id: 'say', label: 'сказати «Привіт!»', color: '#9966ff' },
  { id: 'jump', label: 'стрибнути', color: '#ffab19' },
];
const START_PROGRAM = ['move', 'say', 'turn', 'move'];
const MAX_BLOCKS = 10;

const STAGE = { w: 320, h: 190 };
const HOME = { x: 160, y: 110, dir: 0, face: 1 };
const EDGE = 24;   // котик не підходить до краю ближче (половина його розміру)
const STEP = 40;
const MS = { move: 480, turn: 360, jump: 520, say: 1000, gap: 90 };

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

/** Котик у стилі сайту, схожий на котика Scratch: стоїть боком, дивиться праворуч (напрям 0°). */
function Cat() {
  const ink = '#1d1733';
  const fur = '#ffab19';
  const cream = '#fff3d6';
  const line = { stroke: ink, strokeWidth: 1.8, strokeLinejoin: 'round', strokeLinecap: 'round' };
  return (
    <g>
      <path d="M-13 6 C-24 6 -27 -6 -21 -13" fill="none" stroke={ink} strokeWidth="7" strokeLinecap="round" />
      <path d="M-13 6 C-24 6 -27 -6 -21 -13" fill="none" stroke={fur} strokeWidth="4" strokeLinecap="round" />
      <rect x="-11" y="10" width="6" height="11" rx="3" fill={fur} {...line} />
      <rect x="4" y="10" width="6" height="11" rx="3" fill={fur} {...line} />
      <ellipse cx="-2" cy="7" rx="13" ry="9.5" fill={fur} {...line} />
      <ellipse cx="2" cy="9.5" rx="6.5" ry="5" fill={cream} />
      <path d="M-1 -16 L0 -27 L7 -19 Z M10 -19 L17 -27 L17 -15 Z" fill={fur} {...line} />
      <circle cx="8" cy="-8" r="11.5" fill={fur} {...line} />
      <ellipse cx="14" cy="-3.5" rx="6.5" ry="4.6" fill={cream} />
      <ellipse cx="10.5" cy="-11" rx="3.6" ry="4.4" fill="#fff" stroke={ink} strokeWidth="1.4" />
      <circle cx="11.8" cy="-10.6" r="1.9" fill={ink} />
      <circle cx="19.2" cy="-6.2" r="1.7" fill={ink} />
      <path d="M14.5 -2.2 Q16.8 0 19 -2.2" fill="none" {...line} strokeWidth="1.4" />
      <path d="M17 -4 L24 -5.5 M17 -2.5 L24 -1.5" fill="none" stroke={ink} strokeWidth="1" strokeLinecap="round" opacity="0.7" />
    </g>
  );
}

export function BlocksDemo() {
  const [prog, setProg] = useState(START_PROGRAM);
  const [times, setTimes] = useState(2);
  const [running, setRunning] = useState(false);
  const [active, setActive] = useState(-1);
  const [say, setSay] = useState(null);
  const pos = useRef(null);
  const turn = useRef(null);
  const arrow = useRef(null);
  const hop = useRef(null);
  const trail = useRef(null);
  const run = useRef(0); // номер запуску: новий запуск чи вихід зі сторінки зупиняє старий

  const paint = (s, lift = 0, points) => {
    pos.current?.setAttribute('transform', `translate(${s.x} ${s.y})`);
    turn.current?.setAttribute('transform', `scale(${s.face} 1)`);
    arrow.current?.setAttribute('transform', `rotate(${s.dir})`);
    hop.current?.setAttribute('transform', `translate(0 ${-lift})`);
    if (points) trail.current?.setAttribute('points', points.map((p) => p.join(',')).join(' '));
  };
  useEffect(() => { paint(HOME, 0, []); return () => { run.current += 1; }; }, []);

  const start = async () => {
    const id = ++run.current;
    const alive = () => run.current === id;
    const calm = prefersCalm();
    const tween = (ms, frame) => new Promise((done) => {
      if (calm) { frame(1); done(); return; }
      const t0 = performance.now();
      const tick = (now) => {
        if (!alive()) { done(); return; }
        const k = Math.min(1, (now - t0) / ms);
        frame(ease(k));
        if (k < 1) requestAnimationFrame(tick); else done();
      };
      requestAnimationFrame(tick);
    });
    const pause = (ms) => new Promise((r) => setTimeout(r, calm ? 0 : ms));

    setRunning(true); setSay(null);
    let s = { ...HOME };
    const path = [[s.x, s.y]];
    paint(s, 0, path);
    for (let round = 0; round < times && alive(); round++) {
      for (let i = 0; i < prog.length && alive(); i++) {
        setActive(i);
        const b = prog[i];
        if (b === 'move') {
          const rad = (s.dir * Math.PI) / 180;
          const to = {
            x: clamp(s.x + STEP * Math.round(Math.cos(rad)), EDGE, STAGE.w - EDGE),
            y: clamp(s.y + STEP * Math.round(Math.sin(rad)), EDGE, STAGE.h - EDGE),
          };
          const from = { ...s };
          path.push([from.x, from.y]);
          await tween(MS.move, (k) => {
            s = { ...s, x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k };
            path[path.length - 1] = [s.x, s.y];
            paint(s, 0, path);
          });
        } else if (b === 'turn') {
          const from = s.dir;
          await tween(MS.turn, (k) => {
            const dir = from + 90 * k;
            const cos = Math.cos((dir * Math.PI) / 180);
            // Дивиться вгору чи вниз — лишається, як був; ліворуч чи праворуч — розвертається
            s = { ...s, dir, face: Math.abs(cos) < 0.05 ? s.face : Math.sign(cos) };
            paint(s);
          });
        } else if (b === 'jump') {
          await tween(MS.jump, (k) => paint(s, 26 * Math.sin(Math.PI * k)));
        } else if (b === 'say') {
          setSay({ text: 'Привіт!', below: s.y < 64 }); // біля верхнього краю — бульбашка під котиком
          await pause(MS.say);
          setSay(null);
        }
        await pause(MS.gap);
      }
    }
    if (alive()) { setActive(-1); setRunning(false); }
  };

  const reset = () => { run.current += 1; setRunning(false); setActive(-1); setSay(null); paint(HOME, 0, []); };

  return (
    <div className="cx-demo cx-split">
      <div className="cx-pane cx-blocks">
        <div className="cx-pane-bar"><span>Блоки</span><button type="button" className="cx-reset" onClick={() => { reset(); setProg(START_PROGRAM); }}>Скинути</button></div>
        <div className="cx-palette" aria-label="Блоки, які можна додати">
          {BLOCKS.map((b) => (
            <button key={b.id} type="button" className="cx-block" style={{ '--b': b.color }} disabled={running}
              onClick={() => setProg((p) => (p.length < MAX_BLOCKS ? [...p, b.id] : p))}>+ {b.label}</button>
          ))}
        </div>
        <div className="cx-script" aria-label="Ваша програма">
          <p className="cx-hat">коли натиснуто 🏁</p>
          <div className="cx-repeat">
            <p>повторити
              <select aria-label="Скільки разів повторити" value={times} disabled={running} onChange={(e) => setTimes(Number(e.target.value))}>
                {[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
              раз(и)
            </p>
            <ol>
              {prog.map((id, i) => {
                const b = BLOCKS.find((x) => x.id === id);
                return (
                  <li key={i} className={`cx-block is-placed ${i === active ? 'is-active' : ''}`} style={{ '--b': b.color }}>
                    {b.label}
                    <button type="button" aria-label={`Прибрати блок «${b.label}»`} disabled={running} onClick={() => setProg((p) => p.filter((_, k) => k !== i))}>×</button>
                  </li>
                );
              })}
              {!prog.length && <li className="cx-empty">Додайте блоки зверху</li>}
            </ol>
          </div>
        </div>
      </div>
      <div className="cx-pane is-out">
        <div className="cx-pane-bar">
          <span>Сцена</span>
          {running
            ? <Button small variant="ghost" onClick={reset}>Стоп ■</Button>
            : <Button small onClick={start} disabled={!prog.length}>Запустити 🏁</Button>}
        </div>
        <svg className="cx-stage" viewBox={`0 0 ${STAGE.w} ${STAGE.h}`} role="img" aria-label="Сцена з котиком">
          <rect className="cx-stage-floor" x="0" y={STAGE.h - 14} width={STAGE.w} height="14" />
          <polyline ref={trail} className="cx-trail" />
          <g ref={pos} className="cx-cat">
            <g ref={arrow} className="cx-cat-dir"><path d="M30 -6 L38 0 L30 6" /></g>
            <g ref={hop}>
              <g ref={turn}><Cat /></g>
            </g>
            {say && (
              <g className="cx-say" transform={say.below ? 'translate(6 26)' : 'translate(6 -60)'}>
                <rect x="0" y="0" width="66" height="26" rx="12" />
                <path d={say.below ? 'M12 1 L8 -7 L20 1 Z' : 'M12 25 L8 33 L20 25 Z'} />
                <text x="33" y="17" textAnchor="middle">{say.text}</text>
              </g>
            )}
          </g>
        </svg>
      </div>
    </div>
  );
}
