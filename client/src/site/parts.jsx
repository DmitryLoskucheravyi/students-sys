/* Спільні частини сторінок сайту: заголовки секцій, слайдер, картки курсів, проєктів, відгуків, квитки, заклик. */
import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { CourseIcon, themeClass } from '../courseLook.jsx';
import { lessonsWord, money } from '../fmt.js';
import { Button, IconButton } from '../ui.jsx';
import { IconExternal, IconLeft, IconLesson, IconPeople, IconPhone, IconQuote, IconRight, IconSpark, IconTick, IconUser } from '../icons.jsx';
import { CTA, GIFT, TRIAL } from './content.js';
import { reviewCourse } from './directions.js';
import { SeoSinkCtx, prettyPhone, telHref, useLead, useSite } from './ctx.js';
import { abs, directionPath, fullTitle, OG_IMAGE, pageJsonLd, safeJson } from './seo.js';
import { coursesWord, homePlans, initials, ticketClass, topicsWord } from './logic.js';
import { prefersCalm, useMedia, useSeenOnce } from './motion.jsx';

/* ───────── Каркас ───────── */

/** Тег у <head>: знайти за селектором або створити. */
function headTag(selector, create) {
  let el = document.head.querySelector(selector);
  if (!el) { el = create(); document.head.append(el); }
  return el;
}
const namedMeta = (name) => headTag(`meta[name="${name}"]`, () => Object.assign(document.createElement('meta'), { name }));

/** Мета сторінки в <head> браузера: після переходу між сторінками все має відповідати новій сторінці. */
function applyHead(meta, site) {
  document.title = fullTitle(meta.title);
  namedMeta('description').content = meta.description;
  namedMeta('robots').content = meta.noindex ? 'noindex, follow' : 'index, follow, max-image-preview:large, max-snippet:-1';
  const og = (prop, value) => {
    const el = headTag(`meta[property="${prop}"]`, () => { const m = document.createElement('meta'); m.setAttribute('property', prop); return m; });
    el.content = value;
  };
  og('og:title', meta.title || fullTitle(null));
  og('og:description', meta.description);
  og('og:image', abs(meta.image || OG_IMAGE));
  const canonical = document.head.querySelector('link[rel="canonical"]');
  if (meta.path && !meta.noindex) {
    og('og:url', abs(meta.path));
    headTag('link[rel="canonical"]', () => Object.assign(document.createElement('link'), { rel: 'canonical' })).href = abs(meta.path);
  } else canonical?.remove();
  // JSON-LD не виконується як скрипт, тож CSP його не блокує
  headTag('script[data-seo]', () => { const sc = document.createElement('script'); sc.type = 'application/ld+json'; sc.dataset.seo = ''; return sc; })
    .textContent = safeJson(pageJsonLd(meta, site));
}

/**
 * Мета сторінки (seo.js: homeMeta, courseMeta…). Під час збірки віддає її в пререндер,
 * у браузері оновлює <head> при переході між сторінками.
 */
export function useSeo(meta) {
  const sink = useContext(SeoSinkCtx);
  const site = useSite().data;
  if (sink) sink.meta = meta;
  const key = JSON.stringify(meta);
  useEffect(() => { applyHead(JSON.parse(key), site); }, [key, site]);
}

export function SectionHead({ title, to, more, children }) {
  return (
    <div className="s-sec-head">
      <h2>{title}</h2>
      <div className="s-sec-tools">
        {to && <Link to={to} className="s-more">{more}<IconRight size={18} /></Link>}
        {children}
      </div>
    </div>
  );
}

export function PageHero({ title, lead, children, center = false }) {
  return (
    <section className={`s-wrap s-page-hero ${center ? 'is-center' : ''}`}>
      <h1>{title}</h1>
      {lead && <p className="s-lead">{lead}</p>}
      {children}
    </section>
  );
}

/** Горизонтальний слайдер: свайп на телефоні (по одній картці), стрілки в заголовку секції ширше. */
export function SliderSection({ title, to, more, label, children }) {
  const ref = useRef(null);
  const go = (dir) => {
    const el = ref.current;
    const card = el?.firstElementChild;
    if (!card) return;
    const gap = parseFloat(getComputedStyle(el).columnGap) || 0;
    el.scrollBy({ left: dir * (card.getBoundingClientRect().width + gap), behavior: 'smooth' });
  };
  return (
    <section className="s-wrap s-sec">
      <SectionHead title={title} to={to} more={more}>
        <span className="s-slider-nav">
          <IconButton label="Попередні" onClick={() => go(-1)}><IconLeft size={20} /></IconButton>
          <IconButton label="Наступні" onClick={() => go(1)}><IconRight size={20} /></IconButton>
        </span>
      </SectionHead>
      <div className="s-slider" ref={ref} role="region" aria-label={label} tabIndex={0}>{children}</div>
    </section>
  );
}

export function Loading() {
  return <div className="s-wrap s-loading" role="status" aria-label="Завантаження"><i /><i /><i /></div>;
}

export function LoadError({ onRetry }) {
  return (
    <div className="s-wrap s-empty">
      <p>Не вдалося завантажити дані.</p>
      <Button variant="ghost" onClick={onRetry}>Спробувати ще</Button>
    </div>
  );
}

/** Дані сайту ще вантажаться, не завантажились або вже є — спільний шаблон сторінок-списків. */
export function SiteData({ children }) {
  const { data, error, reload } = useSite();
  if (error && !data) return <LoadError onRetry={reload} />;
  if (!data) return <Loading />;
  return children(data);
}

/* ───────── Картки ───────── */

export const siteImage = (name) => `/api/site/images/${name}`;

/** Іконка напрямку на сайті: своя картинка, якщо адмін її завантажив, інакше — іконка першого курсу. */
export function DirectionIcon({ d, size }) {
  if (d.icon_image) return <span className="course-ico is-big is-own" aria-hidden="true"><img src={siteImage(d.icon_image)} alt="" /></span>;
  return <CourseIcon course={d} size={size} big />;
}

/** Картка «курсу» на сайті — це напрямок: вигляд від першого курсу, під назвою — курси, з яких він складається. */
export function CourseCard({ c }) {
  const lead = useLead();
  const href = directionPath(c, useSite().data?.directions);
  const several = c.courses.length > 1;
  return (
    <article className={`s-card s-course ${themeClass(c.theme)} ${c.cover ? 'has-cover' : ''}`}>
      <span className="s-course-cover">
        {c.cover && <img className="s-course-bg" src={siteImage(c.cover)} alt="" loading="lazy" />}
        <DirectionIcon d={c} size={30} />
        {!c.cover && <span className="s-course-mark" aria-hidden="true">{c.icon_image ? <img src={siteImage(c.icon_image)} alt="" loading="lazy" /> : <CourseIcon course={c} size={150} />}</span>}
        {several
          ? <span className="s-course-count">{coursesWord(c.courses.length)}</span>
          : c.steps > 0 && <span className="s-course-count">{topicsWord(c.steps)}</span>}
      </span>
      <div className="s-course-body">
        <h3><Link to={href} className="s-course-link">{c.title}</Link></h3>
        {c.summary && <p>{c.summary}</p>}
        {several && <ol className="s-course-parts">{c.courses.map((x, k) => <li key={x.id}><b>{k + 1}</b>{x.title}</li>)}</ol>}
        <div className="s-course-actions">
          <Link to={href} className="btn btn-ghost">Детальніше</Link>
          <Button onClick={() => lead(`Курс: ${c.title}`)}>Записатись</Button>
        </div>
      </div>
    </article>
  );
}

/** Проєкт учня: скрін (або заглушка в кольорах курсу), назва, автор і курс, посилання на сам проєкт. */
export function ProjectCard({ p }) {
  return (
    <article className={`s-card s-project ${themeClass(p.course_theme)}`}>
      <div className="s-project-shot">
        {p.image
          ? <img src={`/api/site/images/${p.image}`} alt={`Скрін проєкту «${p.title}»`} loading="lazy" />
          : <span className="s-project-ph" aria-hidden="true">{'</>'}</span>}
      </div>
      <div className="s-project-body">
        <h3>{p.url
          ? <a href={p.url} target="_blank" rel="noopener noreferrer nofollow" className="s-project-link">{p.title}</a>
          : p.title}</h3>
        {(p.author || p.course_title) && <p className="s-project-by">{[p.author, p.course_title].filter(Boolean).join(', ')}</p>}
        {p.description && <p className="s-project-text">{p.description}</p>}
        {p.url && <span className="s-project-go" aria-hidden="true">Відкрити проєкт<IconExternal size={16} /></span>}
      </div>
    </article>
  );
}

export function ReviewCard({ r }) {
  return (
    <figure className="s-card s-review">
      <IconQuote size={28} className="s-review-q" />
      <blockquote>{r.text}</blockquote>
      <figcaption>
        <span className="s-review-ava" aria-hidden="true">{initials(r.author)}</span>
        <span>
          <strong>{r.author}</strong>
          {(r.author_role || reviewCourse(r)) && <small>{[r.author_role, reviewCourse(r)].filter(Boolean).join(', ')}</small>}
        </span>
      </figcaption>
    </figure>
  );
}

export function PlanTicket({ p }) {
  const lead = useLead();
  return (
    <article className={`ticket s-ticket ${ticketClass(p.color)}`}>
      <div className="ticket-main">
        <h3>{p.name}</h3>
        <p className="ticket-count">{lessonsWord(p.lessons_count)}</p>
        <p className="s-ticket-per">{money(p.price_per_lesson)} за заняття</p>
      </div>
      <div className="ticket-stub">
        <strong>{money(p.total)}</strong>
        <small>за абонемент</small>
        <button type="button" className="btn btn-onred btn-small" onClick={() => lead(`Абонемент: ${p.name}`)}>Записатись</button>
      </div>
    </article>
  );
}

/* ───────── Ціни на головній ───────── */

const PLANS_SWAP = 4200; // мс: компʼютер, бокові квитки міняються
const PLANS_STEP = 3200; // мс: телефон, слайдер перескакує
const PLANS_HOLD = 6000; // мс: після дотику автоперемикання чекає

/** Ціни на головній: які квитки показати — homePlans() у logic.js. */
export function HomePlans({ plans }) {
  const wide = useMedia('(min-width: 900px)');
  const five = plans.length >= 5;
  const [alt, setAlt] = useState(false);
  useEffect(() => {
    if (!wide || !five || prefersCalm()) return undefined;
    const t = setInterval(() => setAlt((a) => !a), PLANS_SWAP);
    return () => clearInterval(t);
  }, [wide, five]);

  const shown = homePlans(plans, { wide, alt });
  if (!wide) return <PlanSlider plans={shown} />;
  return (
    <div className={`s-tickets s-plans-row ${five ? 'is-five' : ''}`}>
      {shown.map((pl, k) => <div key={k === 1 ? 'mid' : pl.id} className={`s-plan-slot ${k === 1 && five ? 'is-mid' : ''}`}><PlanTicket p={pl} /></div>)}
    </div>
  );
}

/** Слайдер квитків на телефоні: сам перескакує, гортається пальцем, без кнопок. */
function PlanSlider({ plans }) {
  const ref = useRef(null);
  const pausedUntil = useRef(0);
  useEffect(() => {
    if (plans.length < 2 || prefersCalm()) return undefined;
    const t = setInterval(() => {
      const el = ref.current;
      if (!el || Date.now() < pausedUntil.current) return;
      const w = el.clientWidth;
      const next = (Math.round(el.scrollLeft / w) + 1) % plans.length;
      el.scrollTo({ left: next * w, behavior: 'smooth' });
    }, PLANS_STEP);
    return () => clearInterval(t);
  }, [plans.length]);
  const hold = () => { pausedUntil.current = Date.now() + PLANS_HOLD; };
  return (
    <div className="s-plan-slider" ref={ref} onTouchStart={hold} onPointerDown={hold} onWheel={hold}>
      {plans.map((pl) => <div key={pl.id} className="s-plan-slide"><PlanTicket p={pl} /></div>)}
    </div>
  );
}

/* ───────── Заклик ───────── */

/** Заклик: «Записатись», роздільник «або», «Зателефонувати». */
export function CtaBand({ title = CTA.title, text = CTA.text, note }) {
  const lead = useLead();
  const phone = useSite().data?.contacts?.phone;
  return (
    <section className="s-wrap">
      <div className="s-cta">
        <div className="s-cta-text">
          <h2>{title}</h2>
          <p>{text}</p>
        </div>
        <div className="s-cta-actions">
          <Button className="btn-onred s-big" onClick={() => lead(note)}>Записатись</Button>
          {phone && (
            <>
              <div className="or-line is-light"><span>або</span></div>
              <a className="btn s-call s-big" href={telHref(phone)}><IconPhone size={20} /><span>{prettyPhone(phone)}</span></a>
            </>
          )}
        </div>
      </div>
    </section>
  );
}

/* ───────── Пробне заняття ───────── */

const TRIAL_ICON = { teacher: IconUser, game: IconSpark, advice: IconTick, parents: IconPeople, prepare: IconLesson };
const TRIAL_LOOP_MS = 15000;  // повне коло циферблата (45 хвилин) в автопоказі
const TRIAL_IDLE_MS = 7000;   // після кліку на етап автопоказ продовжується через стільки

/** Межі етапів на циферблаті: [від, до] у частках кола. */
const TRIAL_ARCS = TRIAL.steps.reduce((acc, s) => [...acc, [acc.at(-1)?.[1] ?? 0, (acc.at(-1)?.[1] ?? 0) + s.share]], []);
const stepAt = (t) => Math.max(0, TRIAL_ARCS.findIndex(([a, b]) => t >= a && t < b));

/**
 * Стрілка циферблата: сама біжить по колу, поки секцію видно; вибір етапу переводить її на середину етапу.
 * Повертає активний етап, хвилину і вибір. Кут стрілки пишеться в --t прямо в DOM (без перерендеру щокадру).
 */
function useTrialClock(box) {
  const [step, setStep] = useState(0);
  const [minute, setMinute] = useState(0);
  const t = useRef(0);
  const idleUntil = useRef(0);
  const apply = useCallback((v) => {
    t.current = v;
    box.current?.style.setProperty('--t', String(v));
    setStep(stepAt(v));
    setMinute(Math.floor(v * TRIAL.minutes));
  }, [box]);
  useEffect(() => {
    const el = box.current;
    if (!el || prefersCalm() || typeof IntersectionObserver === 'undefined') return undefined;
    let raf = 0;
    let last = 0;
    const tick = (now) => {
      const dt = last ? now - last : 0;
      last = now;
      if (now > idleUntil.current && !document.hidden) apply((t.current + dt / TRIAL_LOOP_MS) % 1);
      raf = requestAnimationFrame(tick);
    };
    const io = new IntersectionObserver(([e]) => {
      cancelAnimationFrame(raf); last = 0;
      if (e.isIntersecting) raf = requestAnimationFrame(tick);
    }, { threshold: 0.3 });
    io.observe(el);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
  }, [box, apply]);
  const choose = (i) => {
    idleUntil.current = performance.now() + TRIAL_IDLE_MS;
    box.current?.classList.add('is-jump');
    apply((TRIAL_ARCS[i][0] + TRIAL_ARCS[i][1]) / 2);
    setTimeout(() => box.current?.classList.remove('is-jump'), 500);
  };
  return { step, minute, choose };
}

/** Циферблат 45 хвилин: кольорові дуги етапів, поділки, стрілка й хвилина в центрі. */
function TrialDial({ step, minute }) {
  const R = 80;
  return (
    <svg className="s-dial" viewBox="0 0 200 200" aria-hidden="true">
      <circle className="s-dial-track" cx="100" cy="100" r={R} />
      {TRIAL_ARCS.map(([a, b], i) => (
        <circle key={i} className={`s-dial-arc is-a${i} ${i === step ? 'is-on' : ''}`} cx="100" cy="100" r={R} pathLength="100"
          strokeDasharray={`${(b - a) * 100 - 1.6} 100`} strokeDashoffset={-a * 100 - 0.8} />
      ))}
      {Array.from({ length: 9 }, (_, i) => (
        <line key={i} className="s-dial-tick" x1="100" y1="34" x2="100" y2={i % 3 ? 40 : 44} transform={`rotate(${i * 40} 100 100)`} />
      ))}
      <g className="s-dial-hand"><circle cx="100" cy={100 - R} r="11" /></g>
      <text className="s-dial-min" x="100" y="104" textAnchor="middle">{minute}</text>
      <text className="s-dial-of" x="100" y="126" textAnchor="middle">хв з {TRIAL.minutes}</text>
    </svg>
  );
}

/** Пробне заняття: ліворуч запрошення й кнопка, праворуч — інтерактивний циферблат 45 хвилин з етапами. */
export function TrialBlock() {
  const lead = useLead();
  const clock = useRef(null);
  const { step, minute, choose } = useTrialClock(clock);
  return (
    <section className="s-wrap s-sec" aria-labelledby="s-trial-title">
      <div className="s-trial">
        <div className="s-trial-info">
          <p className="s-trial-badge">Безкоштовно</p>
          <h2 id="s-trial-title">{TRIAL.title}</h2>
          <p className="s-trial-lead">{TRIAL.lead}</p>
          <ul className="s-trial-meta">{TRIAL.meta.map((m) => <li key={m}>{m}</li>)}</ul>
          <Button className="s-big s-trial-cta" onClick={() => lead('Пробне заняття')}>Записатись на пробне</Button>
        </div>
        <div className="s-trial-clock" ref={clock} style={{ '--t': 0 }}>
          <TrialDial step={step} minute={minute} />
          <div className="s-trial-steps" role="tablist" aria-label="Як мине пробне заняття">
            {TRIAL.steps.map((s, i) => {
              const Icon = TRIAL_ICON[s.icon];
              return (
                <button key={s.title} type="button" role="tab" aria-selected={i === step}
                  className={`s-trial-step is-a${i} ${i === step ? 'is-on' : ''}`} onClick={() => choose(i)}>
                  <span className="s-trial-ico" aria-hidden="true"><Icon size={20} /></span>
                  <small>{s.when}</small>
                  <b>{s.title}</b>
                  <span className="s-trial-step-text"><span>{s.text}</span></span>
                </button>
              );
            })}
          </div>
        </div>
        <ul className="s-trial-notes">
          {TRIAL.notes.map((n) => {
            const Icon = TRIAL_ICON[n.icon];
            return (
              <li key={n.title}>
                <span className="s-trial-ico" aria-hidden="true"><Icon size={20} /></span>
                <b>{n.title}</b>
                <span>{n.text}</span>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

/* ───────── Подарунковий сертифікат ───────── */

/** Номінали — абонементи з кабінету на 4 і 8 занять (якщо таких немає — два найменші пакети). */
export function giftPlans(plans = []) {
  const byCount = GIFT.lessons.map((n) => plans.find((p) => Number(p.lessons_count) === n)).filter(Boolean);
  return byCount.length ? byCount : plans.filter((p) => Number(p.lessons_count) > 1).slice(0, 2);
}

/** Картка «Подаруйте навичку»: номінал веде в заявку з позначкою, який сертифікат хочуть. */
export function GiftCard({ plans, inline = false }) {
  const lead = useLead();
  const list = giftPlans(plans);
  if (!list.length) return null;
  return (
    <section className={inline ? 's-sec' : 's-wrap s-sec'} aria-labelledby="s-gift-title">
      <div className="s-gift">
        <div className="s-gift-text">
          <h2 id="s-gift-title">{GIFT.title}</h2>
          <p>{GIFT.lead}</p>
        </div>
        <ul className="s-gift-amounts">
          {list.map((p) => (
            <li key={p.id}>
              <button type="button" className="s-gift-amount" onClick={() => lead(`Подарунковий сертифікат: ${money(p.total)}, ${lessonsWord(p.lessons_count)}`)}>
                <strong>{money(p.total)}</strong>
                <span>{lessonsWord(p.lessons_count)}</span>
                <em>Подарувати<IconRight size={16} /></em>
              </button>
            </li>
          ))}
        </ul>
        <svg className="s-gift-bow" viewBox="0 0 120 120" aria-hidden="true">
          <rect x="18" y="48" width="84" height="58" rx="8" />
          <rect x="12" y="34" width="96" height="18" rx="5" />
          <path d="M60 34v72" />
          <path d="M60 34c-10-20-34-22-30-6 2 7 18 7 30 6zM60 34c10-20 34-22 30-6-2 7-18 7-30 6z" />
        </svg>
      </div>
    </section>
  );
}
