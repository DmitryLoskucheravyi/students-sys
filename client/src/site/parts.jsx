/* Спільні частини сторінок сайту: заголовки секцій, слайдер, картки курсів, проєктів, відгуків, квитки, заклик. */
import { useContext, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { CourseIcon, themeClass } from '../courseLook.jsx';
import { lessonsWord, money } from '../fmt.js';
import { Button, IconButton } from '../ui.jsx';
import { IconClock, IconExternal, IconLeft, IconLesson, IconPeople, IconPhone, IconQuote, IconRight, IconSpark, IconTick, IconUser } from '../icons.jsx';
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

const TRIAL_ICON = { clock: IconClock, teacher: IconUser, game: IconSpark, advice: IconTick, parents: IconPeople, prepare: IconLesson };

/** Що буде на пробному занятті: тривалість, хто веде, що зробить дитина, що отримають батьки. */
/** Пробне заняття: заголовок і кнопка по центру, навколо — розкидані картки під кутом (у 3D), що злітаються при появі. */
/** Товщина картки-цеглинки: шари тієї ж заокругленої форми, складені вглиб */
const BRICK_LAYERS = Array.from({ length: 10 }, (_, i) => i + 1);

export function TrialBlock() {
  const lead = useLead();
  const [ref, seen] = useSeenOnce({ threshold: 0.2 });
  const [armed, setArmed] = useState(false); // до гідрації картки видно одразу (HTML без JS)
  useEffect(() => setArmed(true), []);
  return (
    <section ref={ref} className={`s-wrap s-sec s-trial ${armed && !seen ? 'is-wait' : ''}`} aria-labelledby="s-trial-title">
      <div className="s-trial-room" aria-hidden="true"><i /><i /><i /><i /><b /><b /><b /></div>
      <div className="s-trial-head">
        <p className="s-trial-badge">Безкоштовно</p>
        <h2 id="s-trial-title">{TRIAL.title}</h2>
        <p className="s-trial-lead">{TRIAL.lead}</p>
        <Button className="s-big" onClick={() => lead('Пробне заняття')}>Записатись на пробне</Button>
      </div>
      <ul className="s-trial-facts">
        {TRIAL.facts.map((f, i) => {
          const Icon = TRIAL_ICON[f.icon];
          return (
            <li key={f.title} className={`is-p${i + 1}`}>
              <span className="s-brick" aria-hidden="true">{BRICK_LAYERS.map((z) => <i key={z} style={{ '--z': z }} />)}</span>
              <span className="s-trial-ico" aria-hidden="true"><Icon size={22} /></span>
              <h3>{f.title}</h3>
              <p>{f.text}</p>
            </li>
          );
        })}
      </ul>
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
