/* Статті для батьків: список (/blog) і стаття (/blog/:slug). Тексти — у articles.js. */
import { Link, useParams } from 'react-router-dom';
import { IconDown, IconRight, IconTick } from '../icons.jsx';
import { Button } from '../ui.jsx';
import { ARTICLES, articlePath, findArticle } from './articles.js';
import { SITE_DIRECTIONS } from './directions.js';
import { articleMeta, blogMeta, directionPath } from './seo.js';
import { useLead } from './ctx.js';
import { CtaBand, PageHero, useSeo } from './parts.jsx';
import { NotFound } from './pages.jsx';

const MONTHS = ['січня', 'лютого', 'березня', 'квітня', 'травня', 'червня', 'липня', 'серпня', 'вересня', 'жовтня', 'листопада', 'грудня'];
const humanDate = (iso) => { const [y, m, d] = iso.split('-').map(Number); return `${d} ${MONTHS[m - 1]} ${y}`; };

/** Картка статті: заголовок, вступ, час читання. Уся картка — посилання. */
export function ArticleCard({ a }) {
  return (
    <article className="s-post">
      <h3><Link to={articlePath(a)}>{a.title}</Link></h3>
      <p>{a.description}</p>
      <p className="s-post-meta">{a.minutes} хв читання<IconRight size={16} /></p>
    </article>
  );
}

export function BlogPage() {
  useSeo(blogMeta());
  return (
    <>
      <PageHero title="Статті для батьків" lead="Прості відповіді на питання, які батьки ставлять найчастіше: з якого віку починати, що обрати і як зробити час за компʼютером корисним." />
      <section className="s-wrap s-sec is-tight">
        <div className="s-posts">{ARTICLES.map((a) => <ArticleCard key={a.slug} a={a} />)}</div>
      </section>
      <CtaBand title="Хочете спробувати?" text="Перше заняття безкоштовне: 45 хвилин з майбутнім викладачем і перша гра за урок." note="Стаття для батьків" />
    </>
  );
}

function Section({ s, id }) {
  return (
    <section id={id}>
      <h2>{s.h}</h2>
      {/* Список — одразу під заголовком, абзаци (висновок) — після нього */}
      {s.list && <ul>{s.list.map((t) => <li key={t}>{t}</li>)}</ul>}
      {s.p?.map((t, i) => <p key={i}>{t}</p>)}
      {s.table && (
        <div className="s-article-table">
          <table>
            <thead><tr>{s.table[0].map((c, i) => <th key={i} scope="col">{c}</th>)}</tr></thead>
            <tbody>{s.table.slice(1).map((row) => <tr key={row[0]}>{row.map((c, i) => (i ? <td key={i}>{c}</td> : <th key={i} scope="row">{c}</th>))}</tr>)}</tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export function ArticlePage() {
  const { slug } = useParams();
  const a = findArticle(slug);
  if (!a) return <NotFound title="Статтю не знайдено" />;
  return <Article a={a} />;
}

/** Якір розділу статті для змісту */
const sectionId = (i) => `rozdil-${i + 1}`;

/**
 * Стаття: на компʼютері дві колонки — текст і бічна колонка, що їде разом зі сторінкою
 * (зміст, пробне заняття, курси за темою). На телефоні одна колонка, зміст — згорнутим блоком над текстом.
 */
function Article({ a }) {
  useSeo(articleMeta(a));
  const lead = useLead();
  const courses = a.courses.map((id) => SITE_DIRECTIONS.find((d) => d.id === id)).filter(Boolean);
  const more = ARTICLES.filter((x) => x.slug !== a.slug).slice(0, 3);
  const toc = [...a.sections.map((s, i) => [sectionId(i), s.h]), ...(a.faq?.length ? [['pytannia', 'Часті питання']] : [])];
  const tocList = <ol>{toc.map(([id, h]) => <li key={id}><a href={`#${id}`}>{h}</a></li>)}</ol>;
  return (
    <>
      <div className="s-wrap s-article-page">
        <article className="s-article">
          <nav className="s-crumbs" aria-label="Хлібні крихти">
            <ol>
              <li><Link to="/">Головна</Link></li>
              <li><Link to="/blog">Статті</Link></li>
              <li aria-current="page">{a.title}</li>
            </ol>
          </nav>
          <h1>{a.title}</h1>
          <p className="s-article-meta"><time dateTime={a.published}>{humanDate(a.published)}</time>, {a.minutes} хв читання</p>
          <p className="s-article-lead">{a.lead}</p>
          {a.takeaways?.length > 0 && (
            <div className="s-article-short">
              <h2>Коротко</h2>
              <ul>{a.takeaways.map((t) => <li key={t}><IconTick size={18} />{t}</li>)}</ul>
            </div>
          )}
          <details className="s-article-toc is-inline">
            <summary>Зміст статті<IconDown size={18} /></summary>
            {tocList}
          </details>
          {a.sections.map((s, i) => <Section key={s.h} s={s} id={sectionId(i)} />)}
          {a.faq?.length > 0 && (
            <section id="pytannia" className="s-article-faq">
              <h2>Часті питання</h2>
              {a.faq.map(({ q, a: ans }) => (
                <details key={q}>
                  <summary><h3>{q}</h3><IconDown size={18} /></summary>
                  <p>{ans}</p>
                </details>
              ))}
            </section>
          )}
        </article>
        <aside className="s-article-side" aria-label="Зміст і корисне">
          <nav className="s-article-toc is-side" aria-label="Зміст статті">
            <p className="s-article-side-h">Зміст</p>
            {tocList}
          </nav>
          <div className="s-article-trial">
            <p className="s-article-side-h">Пробне заняття</p>
            <p>45 хвилин з майбутнім викладачем. Дитина зробить першу гру, а Ви отримаєте рекомендацію курсу.</p>
            <Button className="btn-wide" onClick={() => lead(`Стаття: ${a.title}`)}>Записатись безкоштовно</Button>
          </div>
          {courses.length > 0 && (
            <div className="s-article-courses">
              <p className="s-article-side-h">Курси за темою</p>
              <ul>
                {courses.map((d) => (
                  <li key={d.id}>
                    <Link to={directionPath(d, SITE_DIRECTIONS)}><b>{d.title}</b><span>{d.ages[0]}–{d.ages[1]} років</span><IconRight size={18} /></Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </aside>
      </div>
      {more.length > 0 && (
        <section className="s-wrap s-sec">
          <h2 className="s-article-more">Ще статті</h2>
          <div className="s-posts">{more.map((x) => <ArticleCard key={x.slug} a={x} />)}</div>
        </section>
      )}
      <CtaBand title="Спробуйте безкоштовно" text="Пробне заняття 45 хвилин: дитина зробить першу гру, а Ви отримаєте рекомендацію курсу." note={`Стаття: ${a.title}`} />
    </>
  );
}
