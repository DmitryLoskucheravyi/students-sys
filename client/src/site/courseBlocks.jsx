/*
 * Блоки сторінки курсу (CourseView у pages.jsx): «Спробуй сам», що дитина вмітиме після 4 / 8 / 16 занять,
 * калькулятор вартості, як проходить заняття, перше й останнє заняття, тест/домашнє/звіт, «чи підійде курс»,
 * слова, страхи батьків, місце курсу на шляху. Дані — у courseExtras.js, програма — у directions.js.
 * Усе рендериться й на сервері (пререндер): інтерактив оживає лише в браузері, важкі речі вантажаться на клік.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { money } from '../fmt.js';
import { Button } from '../ui.jsx';
import { IconDown, IconRight, IconTick } from '../icons.jsx';
import { COURSE_EXTRAS, INTERESTS, LESSON_FLOW } from './courseExtras.js';
import { SITE_DIRECTIONS, courseLength, lessonsLabel, monthsLabel } from './directions.js';
import { directionPath } from './seo.js';
import { useLead } from './ctx.js';
import { Reveal } from './motion.jsx';
import { useCursor } from './cursor.jsx';
import { BookOpen, CircleCheck, Clock, CodeXml, House, Laptop, Lightbulb, PencilLine } from 'lucide-react';

export const extrasOf = (d) => COURSE_EXTRAS[d.id] ?? null;

/** Заголовок блоку сторінки курсу: маленький номер-надзаголовок і великий заголовок. */
function Head({ kicker, title, lead }) {
  return (
    <div className="cx-head">
      {kicker && <p className="cx-kicker">{kicker}</p>}
      <h2>{title}</h2>
      {lead && <p className="cx-lead">{lead}</p>}
    </div>
  );
}

/* ───────── 1. Спробуй сам ───────── */

export function CourseDemo({ d }) {
  const demo = extrasOf(d)?.demo;
  if (!demo) return null;
  const Demo = { python: PythonDemo, web: WebDemo, scratch: BlocksDemo, prompt: PromptDemo, typing: TypingDemo, api: ApiDemo }[demo.kind];
  if (!Demo) return null;
  return (
    <section className="s-wrap s-sec cx is-band is-tint" aria-labelledby="cx-demo">
      <div className="cx-head"><p className="cx-kicker">Спробуй сам</p><h2 id="cx-demo">{demo.title}</h2></div>
      <Demo demo={demo} />
    </section>
  );
}

const RUN_LIMIT = 5000; // мс на виконання коду: далі зупиняємо (нескінченний цикл)

function PythonDemo({ demo }) {
  const [code, setCode] = useState(demo.code);
  const [state, setState] = useState({ phase: 'idle', out: '', error: '' });
  const worker = useRef(null);
  const timer = useRef(0);
  const ready = useRef(false);
  useEffect(() => () => { worker.current?.terminate(); clearTimeout(timer.current); }, []);
  // Поки Python вантажиться чи виконує код — курсор показує завантаження
  const { setLoading } = useCursor();
  const working = state.phase !== 'idle';
  useEffect(() => {
    if (!working) return undefined;
    setLoading(true);
    return () => setLoading(false);
  }, [working, setLoading]);

  const run = () => {
    clearTimeout(timer.current);
    const startTimer = (w) => {
      timer.current = setTimeout(() => {
        w.terminate(); worker.current = null; ready.current = false;
        setState({ phase: 'idle', out: '', error: 'Програма працює надто довго (можливо, нескінченний цикл), тож ми її зупинили.' });
      }, RUN_LIMIT);
    };
    let w = worker.current;
    if (!w) {
      // Перший запуск: Python вантажиться (кілька МБ, лише раз). Таймер стартує, коли він готовий
      w = new Worker(new URL('./pyWorker.js', import.meta.url), { type: 'module' });
      worker.current = w;
      ready.current = false;
      setState({ phase: 'loading', out: '', error: '' });
    } else {
      setState((st) => ({ ...st, phase: 'running' }));
      startTimer(w);
    }
    w.onmessage = (e) => {
      const m = e.data;
      if (m.type === 'ready') { ready.current = true; setState((st) => ({ ...st, phase: 'running' })); startTimer(w); }
      else if (m.type === 'fail') { w.terminate(); worker.current = null; setState({ phase: 'idle', out: '', error: 'Не вдалося завантажити Python. Спробуйте ще раз.' }); }
      else if (m.type === 'done') { clearTimeout(timer.current); setState({ phase: 'idle', out: m.out, error: m.error || '' }); }
    };
    w.postMessage({ code });
  };

  return (
    <div className="cx-demo cx-split">
      <div className="cx-pane">
        <div className="cx-pane-bar"><span>main.py</span><button type="button" className="cx-reset" onClick={() => setCode(demo.code)}>Скинути</button></div>
        <textarea className="cx-code" spellCheck="false" aria-label="Код на Python" value={code} onChange={(e) => setCode(e.target.value)} rows={code.split('\n').length + 1} />
      </div>
      <div className="cx-pane is-out">
        <div className="cx-pane-bar">
          <span>Результат</span>
          <Button small onClick={run} busy={state.phase !== 'idle'}>Запустити ▶</Button>
        </div>
        <pre className="cx-out" aria-live="polite">
          {state.phase === 'loading' && 'Завантажуємо Python (лише перший раз, кілька секунд)…'}
          {state.phase === 'running' && 'Виконуємо…'}
          {state.phase === 'idle' && !state.out && !state.error && 'Натисніть «Запустити», щоб побачити, що виведе програма.'}
          {state.phase === 'idle' && state.out}
          {state.phase === 'idle' && state.error && <span className="cx-err">{state.out ? '\n' : ''}{state.error}</span>}
        </pre>
      </div>
    </div>
  );
}

function WebDemo({ demo }) {
  const [code, setCode] = useState(demo.code);
  // Без скриптів (sandbox без allow-scripts): лише HTML і CSS
  const doc = `<!doctype html><meta charset="utf-8"><style>body{font-family:system-ui,sans-serif;margin:16px;color:#17151e}</style>${code}`;
  return (
    <div className="cx-demo cx-split">
      <div className="cx-pane">
        <div className="cx-pane-bar"><span>index.html</span><button type="button" className="cx-reset" onClick={() => setCode(demo.code)}>Скинути</button></div>
        <textarea className="cx-code" spellCheck="false" aria-label="Код HTML і CSS" value={code} onChange={(e) => setCode(e.target.value)} rows={code.split('\n').length + 1} />
      </div>
      <div className="cx-pane is-out">
        <div className="cx-pane-bar"><span>Сайт</span><span className="cx-live">наживо</span></div>
        <iframe className="cx-frame" title="Результат коду" sandbox="" srcDoc={doc} />
      </div>
    </div>
  );
}

/* Конструктор блоків у дусі Scratch: блоки додаються кліком, котик виконує програму на сцені. */
const BLOCKS = [
  { id: 'move', label: 'іти 40 кроків', color: '#4c97ff' },
  { id: 'turn', label: 'поворот ↻ 90°', color: '#4c97ff' },
  { id: 'say', label: 'сказати «Привіт!»', color: '#9966ff' },
  { id: 'jump', label: 'стрибнути', color: '#ffab19' },
];
const START_PROGRAM = ['move', 'say', 'turn', 'move'];

function BlocksDemo() {
  const [prog, setProg] = useState(START_PROGRAM);
  const [times, setTimes] = useState(2);
  const [cat, setCat] = useState({ x: 160, y: 95, dir: 0, say: '', jump: false });
  const [trail, setTrail] = useState([]);
  const [running, setRunning] = useState(false);
  const stop = useRef(false);
  useEffect(() => () => { stop.current = true; }, []);

  const run = async () => {
    stop.current = false;
    setRunning(true);
    let s = { x: 160, y: 95, dir: 0, say: '', jump: false };
    const path = [[s.x, s.y]];
    setCat(s); setTrail([...path]);
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    for (let k = 0; k < times && !stop.current; k++) {
      for (const b of prog) {
        if (stop.current) break;
        if (b === 'move') {
          const rad = (s.dir * Math.PI) / 180;
          const wrap = (v, max) => ((v % max) + max) % max;
          const nx = s.x + 40 * Math.round(Math.cos(rad));
          const ny = s.y + 40 * Math.round(Math.sin(rad));
          const out = nx < 0 || nx > 320 || ny < 0 || ny > 190;
          s = { ...s, say: '', x: wrap(nx, 320), y: wrap(ny, 190) };
          // Вийшов за край — зʼявляється з протилежного боку, слід починається заново
          if (out) path.length = 0;
          path.push([s.x, s.y]);
        } else if (b === 'turn') s = { ...s, say: '', dir: (s.dir + 90) % 360 };
        else if (b === 'say') s = { ...s, say: 'Привіт!' };
        else if (b === 'jump') { setCat({ ...s, jump: true }); await wait(260); s = { ...s, jump: false }; }
        setCat(s); setTrail([...path]);
        await wait(420);
      }
    }
    setRunning(false);
  };

  return (
    <div className="cx-demo cx-split">
      <div className="cx-pane cx-blocks">
        <div className="cx-pane-bar"><span>Блоки</span><button type="button" className="cx-reset" onClick={() => setProg(START_PROGRAM)}>Скинути</button></div>
        <div className="cx-palette" aria-label="Блоки, які можна додати">
          {BLOCKS.map((b) => (
            <button key={b.id} type="button" className="cx-block" style={{ '--b': b.color }} onClick={() => setProg((p) => (p.length < 10 ? [...p, b.id] : p))}>+ {b.label}</button>
          ))}
        </div>
        <div className="cx-script" aria-label="Ваша програма">
          <p className="cx-hat">коли натиснуто 🏁</p>
          <div className="cx-repeat">
            <p>повторити
              <select aria-label="Скільки разів повторити" value={times} onChange={(e) => setTimes(Number(e.target.value))}>
                {[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
              раз(и)
            </p>
            <ol>
              {prog.map((id, i) => {
                const b = BLOCKS.find((x) => x.id === id);
                return (
                  <li key={i} className="cx-block is-placed" style={{ '--b': b.color }}>
                    {b.label}
                    <button type="button" aria-label={`Прибрати блок «${b.label}»`} onClick={() => setProg((p) => p.filter((_, k) => k !== i))}>×</button>
                  </li>
                );
              })}
              {!prog.length && <li className="cx-empty">Додайте блоки зверху</li>}
            </ol>
          </div>
        </div>
      </div>
      <div className="cx-pane is-out">
        <div className="cx-pane-bar"><span>Сцена</span><Button small onClick={run} busy={running}>Запустити 🏁</Button></div>
        <svg className="cx-stage" viewBox="0 0 320 190" role="img" aria-label="Сцена з котиком">
          <polyline points={trail.map((p) => p.join(',')).join(' ')} className="cx-trail" />
          <g className={`cx-cat ${cat.jump ? 'is-jump' : ''}`} style={{ transform: `translate(${cat.x}px, ${cat.y}px)` }}>
            <g style={{ transform: `rotate(${cat.dir}deg)` }}>
              <ellipse cx="0" cy="0" rx="15" ry="11" fill="#ffab19" stroke="#c77f00" strokeWidth="2" />
              <path d="M-9 -7 L-12 -17 L-3 -10 Z M9 -7 L12 -17 L3 -10 Z" fill="#ffab19" stroke="#c77f00" strokeWidth="2" strokeLinejoin="round" />
              <circle cx="-5" cy="-2" r="2" fill="#2a1b3d" /><circle cx="5" cy="-2" r="2" fill="#2a1b3d" />
              <path d="M-3 4 Q0 7 3 4" fill="none" stroke="#2a1b3d" strokeWidth="1.6" strokeLinecap="round" />
              <path d="M15 0 l7 -3" stroke="#2a1b3d" strokeWidth="2" strokeLinecap="round" />
            </g>
            {cat.say && (
              <g transform="translate(10 -40)">
                <rect x="0" y="0" width="64" height="24" rx="10" fill="#fff" stroke="#2a1b3d" strokeWidth="1.5" />
                <text x="32" y="16" textAnchor="middle" fontSize="11" fontWeight="700" fill="#2a1b3d">{cat.say}</text>
              </g>
            )}
          </g>
        </svg>
      </div>
    </div>
  );
}

function PromptDemo({ demo }) {
  const [k, setK] = useState(0);
  const p = demo.prompts[k];
  return (
    <div className="cx-demo cx-prompt">
      <div className="cx-tabs" role="tablist" aria-label="Варіанти промпту">
        {demo.prompts.map((x, i) => (
          <button key={x.label} type="button" role="tab" aria-selected={i === k} className={i === k ? 'is-on' : ''} onClick={() => setK(i)}>{x.label}</button>
        ))}
      </div>
      <div className="cx-chat" role="tabpanel">
        <p className="cx-msg is-me"><b>Промпт</b>{p.prompt}</p>
        <p className="cx-msg is-ai" key={k}><b>ШІ</b>{p.answer}</p>
        <div className="cx-meter" aria-label={`Точність опису: ${k + 1} з ${demo.prompts.length}`}>
          {demo.prompts.map((_, i) => <span key={i} className={i <= k ? 'is-on' : ''} />)}
          <small>{['Розмито', 'Краще', 'Точно'][k] ?? ''}</small>
        </div>
      </div>
    </div>
  );
}

const TYPING_SECONDS = 30;

function TypingDemo({ demo }) {
  const [typed, setTyped] = useState('');
  const [left, setLeft] = useState(TYPING_SECONDS);
  const [phase, setPhase] = useState('idle'); // idle, run, done
  useEffect(() => {
    if (phase !== 'run') return undefined;
    const t = setInterval(() => setLeft((s) => {
      if (s <= 1) { setPhase('done'); return 0; }
      return s - 1;
    }), 1000);
    return () => clearInterval(t);
  }, [phase]);
  const correct = [...typed].filter((c, i) => c === demo.text[i]).length;
  const cpm = Math.round((correct * 60) / TYPING_SECONDS);
  const onType = (v) => {
    if (phase === 'done') return;
    if (phase === 'idle') setPhase('run');
    setTyped(v.slice(0, demo.text.length));
    if (v.length >= demo.text.length) setPhase('done');
  };
  const reset = () => { setTyped(''); setLeft(TYPING_SECONDS); setPhase('idle'); };
  return (
    <div className="cx-demo cx-typing">
      <p className="cx-typing-text" aria-hidden="true">
        {[...demo.text].map((c, i) => (
          <span key={i} className={i < typed.length ? (typed[i] === c ? 'is-ok' : 'is-bad') : i === typed.length ? 'is-cur' : ''}>{c}</span>
        ))}
      </p>
      <textarea className="cx-typing-input" aria-label="Друкуйте текст тут" placeholder="Почніть друкувати тут: таймер стартує з першої літери"
        value={typed} onChange={(e) => onType(e.target.value)} disabled={phase === 'done'} rows={2} spellCheck="false" autoComplete="off" />
      <div className="cx-typing-bar">
        <span className="cx-timer"><b>{left}</b> с</span>
        {phase === 'done'
          ? <p className="cx-score" role="status"><b>{cpm}</b> знаків за хвилину. {cpm >= 100 ? 'Чудово!' : 'На курсі цей результат зросте в кілька разів.'}</p>
          : <p className="muted">Правильних знаків: {correct}</p>}
        <Button small variant="ghost" onClick={reset}>Ще раз</Button>
      </div>
    </div>
  );
}

function ApiDemo({ demo }) {
  const [res, setRes] = useState(null);
  const [busy, setBusy] = useState(false);
  const { setLoading } = useCursor();
  const send = async () => {
    setBusy(true);
    setLoading(true);
    const t0 = performance.now();
    try {
      const r = await fetch(demo.endpoint);
      const body = await r.json();
      setRes({ status: r.status, ms: Math.round(performance.now() - t0), body });
    } catch {
      setRes({ status: 0, ms: Math.round(performance.now() - t0), body: { error: 'Немає звʼязку із сервером' } });
    } finally {
      setBusy(false);
      setLoading(false);
    }
  };
  return (
    <div className="cx-demo cx-api">
      <div className="cx-api-req">
        <code><b>GET</b> {demo.endpoint}</code>
        <Button onClick={send} busy={busy}>Надіслати запит</Button>
      </div>
      <pre className="cx-out" aria-live="polite">
        {busy && 'Чекаємо відповідь… (якщо сервер спав, перший раз це кілька секунд)'}
        {!busy && !res && 'Відповідь сервера зʼявиться тут.'}
        {!busy && res && <><span className="cx-status">{res.status || 'помилка'} • {res.ms} мс</span>{'\n'}{JSON.stringify(res.body, null, 2)}</>}
      </pre>
    </div>
  );
}

/* ───────── 2. Що вмітиме після 4 / 8 / 16 занять ───────── */

export const TIMELINE_STEPS = [4, 8, 16];

export function CourseTimeline({ d }) {
  const items = extrasOf(d)?.timeline;
  if (!items?.length) return null;
  return (
    <section className="s-wrap s-sec cx">
      <Head kicker="Результат" title="Що дитина вмітиме" />
      <ol className="cx-timeline">
        {items.map((text, i) => {
          const n = TIMELINE_STEPS[i];
          return (
            <li key={n}>
              <span className="cx-dot" aria-hidden="true">{n}</span>
              <p className="cx-when">Після {n} занять</p>
              <p>{text}</p>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/* ───────── 3. Порахуйте вартість ───────── */

/** Скільки занять на місяць при N на тиждень і який абонемент для цього. Чиста функція (тести). */
export function monthlyPlan(perWeek, plans = []) {
  const perMonth = perWeek * 4;
  const sorted = [...plans].filter((p) => Number(p.lessons_count) > 1).sort((a, b) => a.lessons_count - b.lessons_count);
  const plan = sorted.find((p) => Number(p.lessons_count) === perMonth) ?? sorted.find((p) => Number(p.lessons_count) >= perMonth) ?? sorted.at(-1);
  if (!plan) return null;
  return { perMonth, plan, monthly: perMonth * Number(plan.price_per_lesson) };
}

export function PriceCalc({ d, plans = [] }) {
  const [perWeek, setPerWeek] = useState(2);
  const r = useMemo(() => monthlyPlan(perWeek, plans), [perWeek, plans]);
  if (!r) return null;
  const len = courseLength(d);
  const months = Math.max(1, Math.round(len.lessons / r.perMonth));
  return (
    <section className="s-wrap s-sec cx">
      <Head kicker="Калькулятор" title="Порахуйте вартість" />
      <div className="cx-calc">
        <fieldset className="cx-calc-pick">
          <legend>Скільки занять на тиждень?</legend>
          {[1, 2, 3].map((n) => (
            <label key={n} className={n === perWeek ? 'is-on' : ''}>
              <input type="radio" name="per-week" value={n} checked={n === perWeek} onChange={() => setPerWeek(n)} />
              {n}
            </label>
          ))}
        </fieldset>
        <dl className="cx-calc-out" aria-live="polite">
          <div><dt>На місяць</dt><dd><b>{money(r.monthly)}</b>{lessonsLabel(r.perMonth)} по {money(r.plan.price_per_lesson)}</dd></div>
          <div><dt>Абонемент</dt><dd><b>«{r.plan.name}»</b>{lessonsLabel(r.plan.lessons_count)}, {money(Number(r.plan.price_per_lesson) * r.plan.lessons_count)}</dd></div>
          <div><dt>Увесь курс</dt><dd><b>≈ {monthsLabel(months)}</b>≈ {lessonsLabel(len.lessons)} за програмою</dd></div>
        </dl>
      </div>
    </section>
  );
}

/* ───────── 4. Як проходить заняття ───────── */

/** Іконки на тлі блоку «Як проходить заняття»: компонент і місце (класи d1…d8 у site.css). */
const FLOW_DECOR = [[Clock, 'd1'], [BookOpen, 'd2'], [CodeXml, 'd3'], [Lightbulb, 'd4'], [PencilLine, 'd5'], [Laptop, 'd6'], [CircleCheck, 'd7'], [House, 'd8']];

export function LessonFlow({ d }) {
  const today = extrasOf(d)?.today;
  return (
    <section className="s-wrap s-sec cx is-band is-deep">
      {/* Іконки на тлі: лише прикраса */}
      <div className="cx-decor" aria-hidden="true">
        {FLOW_DECOR.map(([Icon, cls], i) => <Icon key={i} className={cls} strokeWidth={1.6} />)}
      </div>
      <Head kicker="60 хвилин" title="Як проходить одне заняття" />
      <ol className="cx-flow">
        {LESSON_FLOW.map((s, i) => (
          <Reveal as="li" key={s.title}>
            <h3><span className="cx-flow-n">{i + 1}</span>{s.title}</h3>
            <p>{s.text}</p>
            {i < LESSON_FLOW.length - 1 && <span className="cx-flow-arrow" aria-hidden="true"><IconDown size={30} /></span>}
          </Reveal>
        ))}
      </ol>
      {today && <p className="cx-today"><b>Приклад із курсу:</b> сьогодні {today}.</p>}
    </section>
  );
}

/* ───────── 5. Перше заняття і останнє ───────── */

export function FirstLast({ d }) {
  const fl = extrasOf(d)?.firstLast;
  if (!fl) return null;
  return (
    <section className="s-wrap s-sec cx">
      <Head kicker="Прогрес" title="Перше заняття і останнє" />
      <div className="cx-fl">
        {[fl.first, fl.last].map((x, i) => (
          <figure key={x.label} className={i ? 'is-last' : ''}>
            <figcaption>{x.label}</figcaption>
            <pre>{x.code}</pre>
          </figure>
        ))}
        <span className="cx-fl-arrow" aria-hidden="true"><IconRight size={26} /></span>
      </div>
    </section>
  );
}

/* ───────── 6. Тест, домашнє, звіт ───────── */

export function CourseTrio({ d }) {
  const t = extrasOf(d)?.trio;
  const [pick, setPick] = useState(null);
  if (!t) return null;
  return (
    <section className="s-wrap s-sec cx is-band is-soft">
      <Head kicker="Зсередини" title="Тест, домашнє і звіт цього курсу" />
      <div className="cx-trio">
        <article className="cx-card">
          <p className="cx-card-tag">Тест після теми</p>
          <h3>{t.test.q}</h3>
          <ul className="cx-options">
            {t.test.options.map((o, i) => {
              const state = pick == null ? '' : i === t.test.right ? 'is-right' : i === pick ? 'is-wrong' : '';
              return (
                <li key={o}>
                  <button type="button" className={state} aria-pressed={pick === i} onClick={() => setPick(i)} disabled={pick != null}>
                    {o}{state === 'is-right' && <IconTick size={16} />}
                  </button>
                </li>
              );
            })}
          </ul>
          {pick != null && <p className="cx-feedback" role="status">{pick === t.test.right ? 'Правильно!' : 'Майже! Правильна відповідь позначена.'}</p>}
        </article>
        <article className="cx-card">
          <p className="cx-card-tag">Домашнє</p>
          <p className="cx-card-text">{t.homework}</p>
        </article>
        <article className="cx-card is-report">
          <p className="cx-card-tag">Рядок зі звіту батькам</p>
          <p className="cx-card-text">«{t.report}»</p>
        </article>
      </div>
    </section>
  );
}

/* ───────── 7. Чи підійде курс? ───────── */

const AGE_GROUPS = [
  { id: '6-8', label: '6–8', range: [6, 8] },
  { id: '9-11', label: '9–11', range: [9, 11] },
  { id: '12-14', label: '12–14', range: [12, 14] },
  { id: '15-18', label: '15–18', range: [15, 18] },
];
const EXPERIENCE = [
  { id: 'none', label: 'Ні, ніколи' },
  { id: 'some', label: 'Трохи, у Scratch чи іграх' },
  { id: 'code', label: 'Так, писав код' },
];

/** Найкращий курс за відповідями: вік, досвід, інтерес. Чиста функція (тести). */
export function recommend({ age, exp, interest }, all = SITE_DIRECTIONS) {
  const [a, b] = AGE_GROUPS.find((g) => g.id === age)?.range ?? [0, 99];
  const mid = (a + b) / 2;
  const scored = all.map((d) => {
    const x = COURSE_EXTRAS[d.id];
    let score = 0;
    if (d.ages[0] <= b && d.ages[1] >= a) score += 4; else score -= 6;
    score -= Math.abs((d.ages[0] + d.ages[1]) / 2 - mid) * 0.4;
    if (x?.interest?.includes(interest)) score += x.interest[0] === interest ? 3 : 2;
    if (d.level === 'next' || d.id === 'frontend-pro' || d.id === 'backend') score += exp === 'code' ? 2 : -3;
    if (exp === 'none' && (d.id === 'scratch' || d.id === 'pc')) score += 1;
    return { d, score };
  });
  scored.sort((p, q) => q.score - p.score);
  return scored[0].d;
}

export function FitQuiz({ d }) {
  const [age, setAge] = useState(null);
  const [exp, setExp] = useState(null);
  const [interest, setInterest] = useState(null);
  const done = age && exp && interest;
  const best = done ? recommend({ age, exp, interest }) : null;
  const q = (title, list, value, set, name) => (
    <fieldset className="cx-q">
      <legend>{title}</legend>
      <div>
        {list.map((o) => (
          <label key={o.id} className={value === o.id ? 'is-on' : ''}>
            <input type="radio" name={name} value={o.id} checked={value === o.id} onChange={() => set(o.id)} />{o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
  return (
    <section className="s-wrap s-sec cx is-band is-soft">
      <Head kicker="3 питання" title="Чи підійде курс вашій дитині?" />
      <div className="cx-quiz">
        {q('Скільки дитині років?', AGE_GROUPS, age, setAge, 'fit-age')}
        {q('Чи програмувала раніше?', EXPERIENCE, exp, setExp, 'fit-exp')}
        {q('Що їй цікавіше?', INTERESTS, interest, setInterest, 'fit-int')}
        <div className="cx-verdict" aria-live="polite">
          {!done && <p className="muted">Відповідайте на три питання, і ми підкажемо.</p>}
          {done && best.id === d.id && <p className="is-yes"><b>Так, цей курс!</b> Він саме для такого віку й інтересів. Почніть із безкоштовного пробного заняття.</p>}
          {done && best.id !== d.id && (
            <p className="is-other"><b>Радимо почати з курсу «{best.title}».</b> <Link to={directionPath(best, SITE_DIRECTIONS)}>Подивитись курс<IconRight size={16} /></Link></p>
          )}
        </div>
      </div>
    </section>
  );
}

/* ───────── 8. Слова, які дитина почне вживати ───────── */

/** Скільки кольорів у наборі карток (is-c0 … is-c5 у site.css) */
const PALETTE = 6;

export function CourseWords({ d }) {
  const words = extrasOf(d)?.words;
  if (!words?.length) return null;
  return (
    <section className="s-wrap s-sec cx">
      <Head kicker="Словник для батьків" title="Слова, які дитина почне вживати вдома" />
      <ul className="cx-words">
        {words.map(([w, text], i) => <li key={w} className={`is-c${i % PALETTE}`}><b>{w}</b><span>{text}</span></li>)}
      </ul>
    </section>
  );
}

/* ───────── 9. Хвилюєтесь, що… ───────── */

export function CourseWorries({ d }) {
  const list = extrasOf(d)?.worries;
  if (!list?.length) return null;
  return (
    <section className="s-wrap s-sec cx is-band is-dark">
      <Head kicker="Чесно" title="Хвилюєтесь, що…" />
      <div className="cx-worries">
        {list.map(([q, a], i) => (
          <article key={q} className={`is-c${(i + 2) % PALETTE}`}>
            <h3>{q}</h3>
            <p>{a}</p>
          </article>
        ))}
      </div>
    </section>
  );
}

/* ───────── 10. Де цей курс на шляху ───────── */

export function CoursePath({ d }) {
  const all = SITE_DIRECTIONS;
  const i = all.findIndex((x) => x.id === d.id);
  const prev = all[i - 1];
  const next = all[i + 1];
  const lead = useLead();
  const node = (x, kind) => (x ? (
    <li className={`cx-node is-${kind}`}>
      {kind === 'now'
        ? <span className="cx-node-in"><small>Цей курс</small><b>{x.title}</b><em>{x.ages[0]}–{x.ages[1]} років</em></span>
        : <Link to={directionPath(x, all)} className="cx-node-in"><small>{kind === 'prev' ? 'Перед ним' : 'Далі'}</small><b>{x.title}</b><em>{x.ages[0]}–{x.ages[1]} років</em></Link>}
    </li>
  ) : (
    <li className={`cx-node is-${kind} is-none`}>
      <span className="cx-node-in"><small>{kind === 'prev' ? 'Перед ним' : 'Далі'}</small><b>{kind === 'prev' ? 'Можна з нуля' : 'Свої проєкти й сертифікат'}</b></span>
    </li>
  ));
  return (
    <section className="s-wrap s-sec cx">
      <Head kicker="Шлях" title="Де цей курс на шляху" />
      <div className="cx-path">
        <svg className="cx-road" viewBox="0 0 600 60" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 40 C 120 0, 220 60, 300 30 S 480 0, 600 30" />
          <path className="cx-road-dash" d="M0 40 C 120 0, 220 60, 300 30 S 480 0, 600 30" />
        </svg>
        <ol>{node(prev, 'prev')}{node(d, 'now')}{node(next, 'next')}</ol>
      </div>
      {next && <p className="cx-path-cta">Після курсу «{d.title}» логічний наступний крок — «{next.title}». <button type="button" className="cx-link" onClick={() => lead(`Курс: ${d.title}`)}>Записатись на пробне</button></p>}
    </section>
  );
}
