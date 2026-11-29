/*
 * Блоки сторінки курсу (CourseView у pages.jsx): «Спробуй сам», що дитина вмітиме після 4 / 8 / 16 занять,
 * калькулятор вартості, як проходить заняття, перше й останнє заняття, тест/домашнє/звіт, «чи підійде курс»,
 * слова, страхи батьків, місце курсу на шляху. Дані — у courseExtras.js, програма — у directions.js.
 * Усе рендериться й на сервері (пререндер): інтерактив оживає лише в браузері, важкі речі вантажаться на клік.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Cat, Earth, Star, Trophy } from 'lucide-react';
import { money } from '../fmt.js';
import { Button } from '../ui.jsx';
import { IconDown, IconRight, IconTick } from '../icons.jsx';
import { COURSE_EXTRAS, INTERESTS, LESSON_FLOW } from './courseExtras.js';
import { SITE_DIRECTIONS, courseLength, lessonsLabel, monthsLabel } from './directions.js';
import { directionPath } from './seo.js';
import { useLead } from './ctx.js';
import { Reveal, prefersCalm } from './motion.jsx';
import { useCursor } from './cursor.jsx';
import { COURSE_MARK, Decor, DECOR } from './decor.jsx';
import { BlocksDemo } from './scratchDemo.jsx';

export const extrasOf = (d) => COURSE_EXTRAS[d.id] ?? null;

/** Заголовок блоку сторінки курсу: маленький номер-надзаголовок і великий заголовок. */
/** Текст із `кодом` і переносами рядків (
): код — моноширинним шрифтом і не рветься посередині. */
function Rich({ text }) {
  return String(text).split('\n').map((line, li) => (
    <span key={li} className="cx-rich-line">
      {line.split(/(`[^`]+`[?!.,:;]?)/).map((part, i) => {
        const m = /^`([^`]+)`([?!.,:;]?)$/.exec(part);
        // Розділовий знак після коду — разом із кодом, щоб не переносився сам на новий рядок
        return m ? <span key={i} className="cx-nowrap"><code className="cx-icode">{m[1]}</code>{m[2]}</span> : part;
      })}
    </span>
  ));
}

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
    <section className={`s-wrap s-sec cx is-band is-tint cx-tall cx-demo-sec is-${demo.kind}`} aria-labelledby="cx-demo">
      <Decor icons={DECOR.demo} />
      <div className="cx-head"><p className="cx-kicker">Спробуй сам</p><h2 id="cx-demo"><Rich text={demo.title} /></h2></div>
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

const PROMPT_TYPE_MS = 28;
const PROMPT_THINK_MS = 700;
const PROMPT_SCORE = ['Розмито', 'Краще', 'Точно'];

/** Промпт друкується по літері, ШІ «думає», і картинка з кожним рівнем отримує нові деталі. */
function usePromptRun(text) {
  const [shown, setShown] = useState(text.length);
  const [ready, setReady] = useState(true);
  const prev = useRef(text);
  useEffect(() => {
    if (prev.current === text) return undefined;
    prev.current = text;
    if (prefersCalm()) { setShown(text.length); setReady(true); return undefined; }
    setShown(0); setReady(false);
    let n = 0;
    let think = 0;
    const tick = setInterval(() => {
      n += 1; setShown(n);
      if (n >= text.length) { clearInterval(tick); think = setTimeout(() => setReady(true), PROMPT_THINK_MS); }
    }, PROMPT_TYPE_MS);
    return () => { clearInterval(tick); clearTimeout(think); };
  }, [text]);
  return { typed: text.slice(0, shown), typing: shown < text.length, ready };
}

function PromptArt({ level, ready }) {
  return (
    <div className={`cx-pr-art is-l${level} ${ready ? 'is-ready' : 'is-busy'}`} aria-hidden="true">
      <span className="cx-pr-glow" />
      <Earth className="cx-pr-earth" absoluteStrokeWidth strokeWidth={2} />
      {[0, 1, 2, 3, 4].map((i) => <Star key={i} className={`cx-pr-star is-s${i}`} absoluteStrokeWidth strokeWidth={2} />)}
      <span className="cx-pr-ground" />
      <span className="cx-pr-cat"><Cat absoluteStrokeWidth strokeWidth={2} /><i className="cx-pr-helmet" /></span>
      <span className="cx-pr-title">Мій космос</span>
      <span className="cx-pr-dots"><i /><i /><i /></span>
    </div>
  );
}

function PromptDemo({ demo }) {
  const [k, setK] = useState(0);
  const p = demo.prompts[k];
  const { typed, typing, ready } = usePromptRun(p.prompt);
  const pct = Math.round(((k + 1) / demo.prompts.length) * 100);
  return (
    <div className="cx-demo cx-prompt2">
      <div className="cx-pr-side">
        <div className="cx-pr-steps" role="tablist" aria-label="Варіанти промпту">
          {demo.prompts.map((x, i) => (
            <button key={x.label} type="button" role="tab" aria-selected={i === k} className={`cx-pr-step ${i === k ? 'is-on' : ''} ${i < k ? 'is-done' : ''}`} onClick={() => setK(i)}>
              <span className="cx-pr-n">{i + 1}</span>
              <span><b>{x.label}</b><small>{x.hint}</small></span>
            </button>
          ))}
        </div>
        <div className="cx-pr-input" role="tabpanel">
          <small>Промпт</small>
          <p>{typed}{typing && <i className="cx-pr-caret" aria-hidden="true" />}</p>
          <button type="button" className="cx-pr-send" onClick={() => setK((k + 1) % demo.prompts.length)}>
            {k < demo.prompts.length - 1 ? 'Додати деталей' : 'Ще раз'}<IconRight size={16} />
          </button>
        </div>
      </div>
      <div className="cx-pr-result" aria-live="polite">
        <PromptArt level={k} ready={ready} />
        <div className="cx-pr-answer">
          <div className="cx-pr-score" style={{ '--p': ready ? pct : 0 }}><b>{ready ? `${pct}%` : '…'}</b><small>{PROMPT_SCORE[k]}</small></div>
          <p key={`${k}-${ready}`}>{ready ? p.answer : 'ШІ думає…'}</p>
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
  const elapsed = TYPING_SECONDS - left;
  const speed = phase === 'done' ? cpm : elapsed > 0 ? Math.round((correct * 60) / elapsed) : 0;
  const accuracy = typed.length ? Math.round((correct / typed.length) * 100) : 100;
  const R = 52;
  const C = 2 * Math.PI * R;
  return (
    <div className="cx-demo cx-typing cx-fill">
      <div className="cx-typing-main">
        <p className="cx-typing-text" aria-hidden="true">
          {[...demo.text].map((c, i) => (
            <span key={i} className={i < typed.length ? (typed[i] === c ? 'is-ok' : 'is-bad') : i === typed.length ? 'is-cur' : ''}>{c}</span>
          ))}
        </p>
        <textarea className="cx-typing-input" aria-label="Друкуйте текст тут" placeholder="Почніть друкувати тут: таймер стартує з першої літери"
          value={typed} onChange={(e) => onType(e.target.value)} disabled={phase === 'done'} rows={3} spellCheck="false" autoComplete="off" />
      </div>
      <aside className="cx-typing-stats" aria-label="Результат">
        <div className="cx-typing-ring">
          <svg viewBox="0 0 120 120" aria-hidden="true">
            <circle cx="60" cy="60" r={R} className="is-track" />
            <circle cx="60" cy="60" r={R} className="is-left" strokeDasharray={C} strokeDashoffset={C * (1 - left / TYPING_SECONDS)} />
          </svg>
          <span className="cx-timer"><b>{left}</b> с</span>
        </div>
        <dl className="cx-typing-nums">
          <div><dt>Знаків за хвилину</dt><dd>{speed}</dd></div>
          <div><dt>Правильних знаків</dt><dd>{correct}</dd></div>
          <div><dt>Точність</dt><dd>{accuracy}%</dd></div>
        </dl>
        {phase === 'done'
          ? <p className="cx-score" role="status"><b>{cpm}</b> знаків за хвилину. {cpm >= 100 ? 'Чудово!' : 'На курсі цей результат зросте в кілька разів.'}</p>
          : <p className="cx-typing-hint">{phase === 'run' ? 'Друкуйте далі, таймер іде' : 'Таймер стартує з першої літери'}</p>}
        <Button small onClick={reset}>Ще раз</Button>
      </aside>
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

const WEEK = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Нд'];
/** Початковий приклад розкладу (і для SSR): у які дні заняття при 1, 2 і 3 заняттях на тиждень */
const WEEK_DAYS = { 1: [5], 2: [1, 3], 3: [0, 2, 4] };
const WEEK_SHUFFLE_MS = 2000;

/** Випадкові n днів тижня, по змозі не підряд (між заняттями — день відпочинку), і не ті самі, що були. */
export function randomDays(n, prev = []) {
  for (let tries = 0; tries < 40; tries += 1) {
    const pick = [...Array(7).keys()].sort(() => Math.random() - 0.5).slice(0, n).sort((a, b) => a - b);
    const apart = pick.every((d, i) => i === 0 || d - pick[i - 1] > 1);
    const same = pick.length === prev.length && pick.every((d, i) => d === prev[i]);
    if (apart && !same) return pick;
  }
  return WEEK_DAYS[n];
}

/** Дні занять міняються раз на 2 секунди: видно, що розклад гнучкий. Поки секція не на екрані — стоїть. */
function useShuffledDays(perWeek, box) {
  const [days, setDays] = useState(WEEK_DAYS[perWeek]);
  useEffect(() => {
    setDays((prev) => (prev.length === perWeek ? prev : randomDays(perWeek, prev)));
    let visible = false;
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; });
    if (box.current) io.observe(box.current);
    const t = setInterval(() => { if (visible && !document.hidden) setDays((prev) => randomDays(perWeek, prev)); }, WEEK_SHUFFLE_MS);
    return () => { clearInterval(t); io.disconnect(); };
  }, [perWeek, box]);
  // Одразу після перемикання 1/2/3 — потрібна кількість днів ще до наступного кадру
  return days.length === perWeek ? days : WEEK_DAYS[perWeek];
}

/** Калькулятор: обираєте 1, 2 чи 3 заняття на тиждень — видно тиждень, ціну на місяць, абонемент і скільки місяців курс. */
export function PriceCalc({ d, plans = [] }) {
  const [perWeek, setPerWeek] = useState(2);
  const r = useMemo(() => monthlyPlan(perWeek, plans), [perWeek, plans]);
  if (!r) return null;
  return <PriceCalcView d={d} r={r} perWeek={perWeek} setPerWeek={setPerWeek} />;
}

function PriceCalcView({ d, r, perWeek, setPerWeek }) {
  const box = useRef(null);
  const days = useShuffledDays(perWeek, box);
  const len = courseLength(d);
  const months = Math.max(1, Math.round(len.lessons / r.perMonth));
  return (
    <section className="s-wrap s-sec cx cx-tall" ref={box}>
      <Decor icons={DECOR.calc} />
      <Head kicker="Калькулятор" title="Порахуйте вартість" />
      <div className="cx-calc2 cx-fill">
        <fieldset className="cx-calc2-pick">
          <legend>Скільки занять на тиждень?</legend>
          <div>
            {[1, 2, 3].map((n) => (
              <label key={n} className={n === perWeek ? 'is-on' : ''}>
                <input type="radio" name="per-week" value={n} checked={n === perWeek} onChange={() => setPerWeek(n)} />
                <b>{n}</b>
                <span>{n === 1 ? 'раз' : 'рази'} на тиждень</span>
              </label>
            ))}
          </div>
        </fieldset>
        <ol className="cx-week" aria-label={`Приклад тижня: заняття ${days.map((i) => WEEK[i]).join(', ')}`}>
          {WEEK.map((w, i) => (
            <li key={w} className={days.includes(i) ? 'is-on' : ''}>
              <span>{w}</span>
              {days.includes(i) ? <em>60 хв</em> : <i aria-hidden="true" />}
            </li>
          ))}
        </ol>
        <div className="cx-calc2-out" aria-live="polite">
          <p className="cx-calc2-price"><small>На місяць</small><b>{money(r.monthly)}</b><span>{lessonsLabel(r.perMonth)} по {money(r.plan.price_per_lesson)}</span></p>
          <p className="cx-calc2-plan"><small>Абонемент</small><b>«{r.plan.name}»</b><span>{lessonsLabel(r.plan.lessons_count)}, {money(Number(r.plan.price_per_lesson) * r.plan.lessons_count)}</span></p>
          <div className="cx-calc2-months">
            <p><small>Увесь курс</small><b>≈ {monthsLabel(months)}</b><span>≈ {lessonsLabel(len.lessons)} за програмою</span></p>
            <ol aria-hidden="true">{Array.from({ length: Math.min(months, 12) }, (_, k) => <li key={`${perWeek}-${k}`} style={{ '--k': k }} />)}</ol>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ───────── 4. Як проходить заняття ───────── */

/** Іконки на тлі блоку «Як проходить заняття» */
/**
 * Стрілки між кроками: від краю кроку, зверненого до наступного, до верху наступного.
 * Рахуються з реальних розмірів карток (і при зміні розміру вікна), малюються поверх тла під картками.
 */
function useFlowArrows(box, items) {
  const [paths, setPaths] = useState([]);
  useEffect(() => {
    const el = box.current;
    if (!el) return undefined;
    const calc = () => {
      const o = el.getBoundingClientRect();
      const rs = items.current.map((n) => n?.getBoundingClientRect()).filter(Boolean);
      const out = [];
      for (let i = 0; i < rs.length - 1; i++) {
        const a = rs[i]; const b = rs[i + 1];
        const toLeft = b.left + b.width / 2 < a.left + a.width / 2;
        const sx = (toLeft ? a.left - 10 : a.right + 10) - o.left;
        const sy = a.top + a.height / 2 - o.top;
        const ex = b.left + b.width / 2 - o.left;
        const ey = b.top - 14 - o.top;
        out.push(`M ${sx} ${sy} C ${sx + (toLeft ? -1 : 1) * 60} ${sy}, ${ex} ${sy + (ey - sy) * 0.3}, ${ex} ${ey}`);
      }
      setPaths(out);
    };
    calc();
    const ro = new ResizeObserver(calc);
    ro.observe(el);
    // Кроки зʼявляються з анімацією зсуву: перераховуємо, коли вона закінчиться
    const timers = [400, 1200, 2400].map((ms) => setTimeout(calc, ms));
    window.addEventListener('load', calc);
    return () => { ro.disconnect(); timers.forEach(clearTimeout); window.removeEventListener('load', calc); };
  }, [box, items]);
  return paths;
}

/** Стрілки малюються за гортанням: кожна наступна — коли попередня домальована. */
function useScrollDraw(box, count) {
  useEffect(() => {
    const el = box.current;
    if (!el || !count) return undefined;
    const lines = [...el.querySelectorAll('.cx-flow2-draw')];
    let raf = 0;
    const draw = () => {
      raf = 0;
      const r = el.getBoundingClientRect();
      const vh = window.innerHeight;
      const p = prefersCalm() ? 1 : Math.min(1, Math.max(0, (vh * 0.8 - r.top) / (r.height * 0.75)));
      lines.forEach((line, i) => { line.style.strokeDashoffset = String(1 - Math.min(1, Math.max(0, p * count - i))); });
    };
    const on = () => { if (!raf) raf = requestAnimationFrame(draw); };
    draw();
    window.addEventListener('scroll', on, { passive: true });
    window.addEventListener('resize', on);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('scroll', on); window.removeEventListener('resize', on); };
  }, [box, count]);
}

export function LessonFlow({ d }) {
  const today = extrasOf(d)?.today;
  const box = useRef(null);
  const items = useRef([]);
  const paths = useFlowArrows(box, items);
  useScrollDraw(box, paths.length);
  return (
    <section className="s-wrap s-sec cx is-band is-deep cx-tall">
      <Decor icons={DECOR.flow} />
      <div className="cx-flow2 cx-fill" ref={box}>
        <Head kicker="60 хвилин" title="Як проходить одне заняття" />
        {/* Стрілки лише на компʼютері, де кроки розкидані зигзагом */}
        <svg className="cx-flow2-arrows" aria-hidden="true">
          <defs>
            <marker id="cx-arrow" viewBox="0 0 12 12" refX="9" refY="6" markerWidth="12" markerHeight="12" markerUnits="userSpaceOnUse" orient="auto">
              <path className="cx-arrow-head" d="M3 1.5 L9.5 6 L3 10.5" />
            </marker>
            {paths.map((p, i) => (
              <mask key={i} id={`cx-flow-m${i}`} maskUnits="userSpaceOnUse">
                <path className="cx-flow2-draw" d={p} pathLength="1" />
              </mask>
            ))}
          </defs>
          {paths.map((p, i) => <path key={i} d={p} markerEnd="url(#cx-arrow)" mask={`url(#cx-flow-m${i})`} />)}
        </svg>
        <ol>
          {LESSON_FLOW.map((s, i) => (
            <Reveal as="li" key={s.title} className={`is-s${i + 1}`}>
              <div className="cx-flow2-step" ref={(n) => { items.current[i] = n; }}>
                <span className="cx-flow2-n">{String(i + 1).padStart(2, '0')}</span>
                <h3>{s.title}</h3>
                <p>{s.text}</p>
              </div>
              {i < LESSON_FLOW.length - 1 && <span className="cx-flow-arrow" aria-hidden="true"><IconDown size={30} /></span>}
            </Reveal>
          ))}
        </ol>
        {today && <p className="cx-today cx-flow2-today"><b>Приклад із курсу:</b> сьогодні {today}.</p>}
      </div>
    </section>
  );
}

/* ───────── 5. Перше заняття і останнє ───────── */

export function FirstLast({ d }) {
  const fl = extrasOf(d)?.firstLast;
  if (!fl) return null;
  const Mark = COURSE_MARK[d.id] ?? Trophy;
  return (
    <section className="s-wrap s-sec cx cx-tall">
      <Head kicker="Прогрес" title="Перше заняття і останнє" />
      <div className="cx-fl2 cx-fill">
        <figure className="cx-fl2-first">
          <div className="cx-fl2-bar" aria-hidden="true"><i /><i /><i /><span>урок 1</span></div>
          <figcaption>{fl.first.label}</figcaption>
          <pre>{fl.first.code}</pre>
        </figure>
        <div className="cx-fl2-way" aria-hidden="true">
          <span className="cx-fl2-chip">16+ занять</span>
          <svg className="is-v" viewBox="0 0 40 120" preserveAspectRatio="none"><path d="M20 0 V110" /><path d="M10 100 L20 114 L30 100" /></svg>
          <svg className="is-h" viewBox="0 0 140 40"><path d="M4 20 C 40 4, 90 36, 126 20" /><path d="M116 10 L130 20 L116 30" /></svg>
        </div>
        <figure className="cx-fl2-last">
          <span className="cx-fl2-art" aria-hidden="true"><Mark absoluteStrokeWidth strokeWidth={2.5} /></span>
          <figcaption>{fl.last.label}</figcaption>
          <p>{fl.last.code}</p>
          <span className="cx-fl2-badge" aria-hidden="true"><IconTick size={30} /></span>
        </figure>
      </div>
    </section>
  );
}

/* ───────── 6. Тест, домашнє, звіт ───────── */

const QUIZ_NEXT_MS = 1100; // мс показуємо, правильна відповідь чи ні, і переходимо далі

const shuffled = (list) => list.map((x) => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map(([, x]) => x);
/** Питання з перемішаними варіантами; right — індекс правильного вже серед перемішаних. */
const shuffleQuestion = (t) => {
  const order = shuffled(t.options.map((_, i) => i));
  return { ...t, options: order.map((i) => t.options[i]), right: order.indexOf(t.right) };
};

/** Міні-тест: питання по одному у випадковому порядку, після відповіді сам переходить до наступного. */
function MiniQuiz({ tests }) {
  // Перший рендер — як у даних (збігається з HTML після пререндеру), перемішуємо вже в браузері
  const [qs, setQs] = useState(tests);
  const [at, setAt] = useState(0);
  const [pick, setPick] = useState(null);
  const [score, setScore] = useState(0);
  const timer = useRef(0);
  const restart = useCallback(() => {
    clearTimeout(timer.current);
    setQs(shuffled(tests).map(shuffleQuestion)); setAt(0); setPick(null); setScore(0);
  }, [tests]);
  useEffect(() => { restart(); return () => clearTimeout(timer.current); }, [restart]);
  const done = at >= qs.length;
  const q = qs[at];
  const answer = (i) => {
    if (pick != null) return;
    setPick(i);
    if (i === q.right) setScore((n) => n + 1);
    timer.current = setTimeout(() => { setPick(null); setAt((n) => n + 1); }, QUIZ_NEXT_MS);
  };
  if (done) {
    return (
      <div className="cx-quiz-end" role="status">
        <b>{score} з {qs.length}</b>
        <p>{score === qs.length ? 'Ідеально! Ви готові до курсу.' : score >= qs.length - 2 ? 'Чудово! Решту пояснимо на заняттях.' : 'Нічого страшного: саме цьому й навчимо.'}</p>
        <Button small onClick={restart}>Ще раз</Button>
      </div>
    );
  }
  return (
    <>
      <ol className="cx-quiz-dots" aria-label={`Питання ${at + 1} з ${qs.length}`}>
        {qs.map((_, i) => <li key={i} className={i < at ? 'is-done' : i === at ? 'is-now' : ''} />)}
      </ol>
      <h3 key={`q${at}`} className="cx-quiz-q"><Rich text={q.q} /></h3>
      <ul className="cx-options" key={`o${at}`}>
        {q.options.map((o, i) => {
          const state = pick == null ? '' : i === q.right ? 'is-right' : i === pick ? 'is-wrong' : '';
          return (
            <li key={o}>
              <button type="button" className={state} aria-pressed={pick === i} onClick={() => answer(i)} disabled={pick != null}>
                <span className="cx-opt-letter" aria-hidden="true">{'АБВГ'[i]}</span>{q.code ? <code className="cx-icode">{o}</code> : o}{state === 'is-right' && <IconTick size={18} />}
              </button>
            </li>
          );
        })}
      </ul>
      <p className="cx-trio2-hint" role="status">{pick == null ? `Питання ${at + 1} з ${qs.length}` : pick === q.right ? 'Правильно!' : 'Майже! Правильна відповідь позначена.'}</p>
    </>
  );
}

export function CourseTrio({ d }) {
  const t = extrasOf(d)?.trio;
  if (!t) return null;
  return (
    <section className="s-wrap s-sec cx is-band is-soft cx-tall">
      <Decor icons={DECOR.trio} />
      <Head kicker="Як це виглядає" title="Тест, домашнє і звіт цього курсу" />
      <div className="cx-trio2 cx-fill">
        <article className="cx-trio2-test">
          <p className="cx-card-tag">Тест після теми</p>
          <MiniQuiz tests={t.tests} />
        </article>
        <div className="cx-trio2-side">
          <article className="cx-trio2-hw">
            <p className="cx-card-tag">Домашнє</p>
            <p className="cx-card-text">{t.homework}</p>
          </article>
          <article className="cx-trio2-report">
            <p className="cx-card-tag">Звіт батькам</p>
            <p className="cx-trio2-bubble">«{t.report}»</p>
          </article>
        </div>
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
/** Явно не той вік для курсу: лише тоді радимо інший. В усіх інших випадках курс підходить. */
const WRONG_AGE = { pc: ['15-18'], scratch: ['15-18'], 'frontend-pro': ['6-8'], backend: ['6-8'] };
export const courseFits = (d, age) => !WRONG_AGE[d.id]?.includes(age);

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
  const answered = [age, exp, interest].filter(Boolean).length;
  const done = answered === 3;
  const fits = courseFits(d, age);
  const best = done && !fits ? recommend({ age, exp, interest }, SITE_DIRECTIONS.filter((x) => x.id !== d.id)) : null;
  const q = (n, title, list, value, set, name) => (
    <fieldset className="cx-q">
      <legend><span className="cx-q-n">{n}</span>{title}</legend>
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
    <section className="s-wrap s-sec cx is-band is-soft cx-tall">
      <Decor icons={DECOR.quiz} />
      <Head kicker="3 питання" title="Чи підійде курс вашій дитині?" />
      <div className="cx-quiz2 cx-fill">
        <div className="cx-quiz2-qs">
          {q(1, 'Скільки дитині років?', AGE_GROUPS, age, setAge, 'fit-age')}
          {q(2, 'Чи програмувала раніше?', EXPERIENCE, exp, setExp, 'fit-exp')}
          {q(3, 'Що їй цікавіше?', INTERESTS, interest, setInterest, 'fit-int')}
        </div>
        <div className={`cx-verdict cx-quiz2-out ${done ? (fits ? 'is-yes' : 'is-other') : ''}`} aria-live="polite">
          <ol className="cx-quiz2-dots" aria-label={`Відповідей: ${answered} з 3`}>{[0, 1, 2].map((k) => <li key={k} className={k < answered ? 'is-on' : ''} />)}</ol>
          {!done && <p className="cx-quiz2-wait"><b>?</b>Відповідайте на три питання, і ми підкажемо.</p>}
          {done && fits && <p className="is-yes"><b>Так, курс підійде!</b> Викладач підлаштує темп і завдання під дитину. Почніть із безкоштовного пробного заняття.</p>}
          {done && !fits && (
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
    <section className="s-wrap s-sec cx cx-tall">
      <Head kicker="Словник для батьків" title="Слова, які дитина почне вживати вдома" />
      {/* Картки-наліпки: розкидані з легким нахилом, при наведенні вирівнюються */}
      <ul className="cx-words cx-stickers cx-fill">
        {words.map(([w, text], i) => <li key={w} className={`is-c${i % PALETTE} is-p${i % 6}`}><b>{w}</b><span>{text}</span></li>)}
      </ul>
    </section>
  );
}

/* ───────── 9. Хвилюєтесь, що… ───────── */

export function CourseWorries({ d }) {
  const list = extrasOf(d)?.worries;
  if (!list?.length) return null;
  return (
    <section className="s-wrap s-sec cx is-band is-dark cx-tall">
      <Decor icons={DECOR.worry} />
      <Head kicker="Чесно" title="Хвилюєтесь, що…" />
      <div className="cx-worries cx-worries2 cx-fill">
        {list.map(([q, a], i) => (
          <article key={q} className={`is-c${(i + 2) % PALETTE}`}>
            <span className="cx-worry-q" aria-hidden="true">“</span>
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
  // Курс «з нуля» — початок шляху: перед ним нічого не показуємо, а в кінці — фініш
  const start = d.level === 'start';
  const prev = start ? null : all[i - 1];
  const next = all[i + 1];
  const lead = useLead();
  const steps = start ? [[d, 'now'], [next, 'next'], next && [null, 'end']] : [[prev, 'prev'], [d, 'now'], [next, 'next']];
  const node = (x, kind) => (x ? (
    <li key={kind} className={`cx-node is-${kind}`}>
      {kind === 'now'
        ? <span className="cx-node-in"><small>Цей курс</small><b>{x.title}</b><em>{x.ages[0]}–{x.ages[1]} років</em></span>
        : <Link to={directionPath(x, all)} className="cx-node-in"><small>{kind === 'prev' ? 'Перед ним' : 'Далі'}</small><b>{x.title}</b><em>{x.ages[0]}–{x.ages[1]} років</em></Link>}
    </li>
  ) : (
    <li key={kind} className={`cx-node is-${kind} is-none`}>
      <span className="cx-node-in"><small>Фініш</small><b>Свої проєкти й сертифікат</b></span>
    </li>
  ));
  return (
    <section className="s-wrap s-sec cx cx-tall">
      <Head kicker="Шлях" title="Де цей курс на шляху" />
      <div className="cx-path2 cx-fill">
        {/* Звивиста дорога: на компʼютері — горизонтально, на телефоні — вниз */}
        <svg className="cx-path2-road is-h" viewBox="0 0 1200 300" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 230 C 200 230, 220 70, 420 80 S 640 240, 800 220 S 1040 60, 1200 70" />
          <path className="is-dash" d="M0 230 C 200 230, 220 70, 420 80 S 640 240, 800 220 S 1040 60, 1200 70" />
        </svg>
        <svg className="cx-path2-road is-v" viewBox="0 0 100 600" preserveAspectRatio="none" aria-hidden="true">
          <path d="M30 0 C 30 120, 80 140, 75 300 S 25 480, 30 600" />
          <path className="is-dash" d="M30 0 C 30 120, 80 140, 75 300 S 25 480, 30 600" />
        </svg>
        <ol className={start ? 'is-start' : ''}>{steps.filter(Boolean).map(([x, kind]) => node(x, kind))}</ol>
      </div>
      {next && <p className="cx-path-cta">Після курсу «{d.title}» логічний наступний крок — «{next.title}». <button type="button" className="cx-link" onClick={() => lead(`Курс: ${d.title}`)}>Записатись на пробне</button></p>}
    </section>
  );
}
