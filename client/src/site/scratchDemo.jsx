/*
 * «Склади програму з блоків» у дусі Scratch: блоки додаються кліком, лисеня Біт виконує програму на сцені.
 * Анімація — власна (requestAnimationFrame, трансформації через ref), без перерендеру React на кожен кадр.
 * Як у Scratch: спрайт не виходить за край сцени (упирається), обертається лише ліворуч-праворуч,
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
const EDGE = { x: 34, top: 36, bottom: 46 }; // спрайт не підходить до краю ближче: місце для нього й стрілки напрямку
const STEP = 40;
const MS = { move: 480, turn: 360, jump: 520, say: 1000, gap: 90 };

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

/** Спрайт — лисеня Біт (client/public/sprites): кадри стоїть, іде, стрибає, махає. Дивиться праворуч (напрям 0°). */
const FRAMES = ['idle', 'walk', 'jump', 'wave'];

function Sprite() {
  return (
    <g className="cx-sprite-frames">
      {FRAMES.map((f) => <image key={f} className={`is-${f}`} href={`/sprites/bit-${f}.svg`} x="-32" y="-42" width="64" height="64" />)}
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
  const pose = (frame) => pos.current?.setAttribute('data-frame', frame);
  useEffect(() => { paint(HOME, 0, []); pose('idle'); return () => { run.current += 1; }; }, []);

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
            x: clamp(s.x + STEP * Math.round(Math.cos(rad)), EDGE.x, STAGE.w - EDGE.x),
            y: clamp(s.y + STEP * Math.round(Math.sin(rad)), EDGE.top, STAGE.h - EDGE.bottom),
          };
          const from = { ...s };
          path.push([from.x, from.y]);
          await tween(MS.move, (k) => {
            pose(Math.floor(k * 6) % 2 ? 'idle' : 'walk'); // крокує: кадри чергуються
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
          pose('jump');
          await tween(MS.jump, (k) => paint(s, 26 * Math.sin(Math.PI * k)));
        } else if (b === 'say') {
          pose('wave');
          setSay({ text: 'Привіт!', below: s.y < 70 }); // біля верхнього краю — бульбашка під спрайтом
          await pause(MS.say);
          setSay(null);
        }
        pose('idle');
        await pause(MS.gap);
      }
    }
    if (alive()) { setActive(-1); setRunning(false); }
  };

  const reset = () => { run.current += 1; setRunning(false); setActive(-1); setSay(null); paint(HOME, 0, []); pose('idle'); };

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
        <svg className="cx-stage" viewBox={`0 0 ${STAGE.w} ${STAGE.h}`} role="img" aria-label="Сцена з лисеням">
          <rect className="cx-stage-floor" x="0" y={STAGE.h - 14} width={STAGE.w} height="14" />
          <polyline ref={trail} className="cx-trail" />
          <g ref={pos} className="cx-sprite">
            <g ref={arrow} className="cx-sprite-dir"><path d="M40 -6 L48 0 L40 6" /></g>
            <g ref={hop}>
              <g ref={turn}><Sprite /></g>
            </g>
            {say && (
              <g className="cx-say" transform={say.below ? 'translate(6 30)' : 'translate(6 -70)'}>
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
