/* Списки тестів: учня на сторінці завдань, менеджера з модерацією, вчителя з його тестами. */
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, useData } from '../../api.js';
import { Button, Empty, ErrorNote, IconButton, Input, LateTag, Loader, Modal, Popover, Status, useAction, useUI } from '../../ui.jsx';
import { IconClose, IconEdit, IconFolder, IconLeft, IconPlus, IconQuiz, IconSearch, IconTick, IconTrash } from '../../icons.jsx';
import { dateTimeShort, isLate, nowLocal } from '../../fmt.js';
import { notify, questionsWord } from './common.js';

/** «1 тест», «3 тести», «5 тестів», «порожня». */
const testsWord = (n) => {
  if (!n) return 'порожня';
  const t = n % 100, u = n % 10;
  return `${n} ${t > 10 && t < 20 ? 'тестів' : u === 1 ? 'тест' : u > 1 && u < 5 ? 'тести' : 'тестів'}`;
};

/** Стан проходження: «Треба пройти» або бал. */
export function QuizState({ a }) {
  if (!a.submitted_at) return <Status kind="warn">Треба пройти</Status>;
  return (
    <>
      {isLate(a.submitted_at, a.due_at) && <LateTag />}
      <Status kind={a.score / a.max_score >= 0.5 ? 'completed' : 'cancelled'}>{a.score} з {a.max_score}</Status>
    </>
  );
}

/** Стан модерації тесту вчителя. */
export const QUIZ_STATUS = { approved: ['completed', 'Схвалено'], pending: ['warn', 'На модерації'], rejected: ['cancelled', 'Відхилено'] };

/** Пункт меню з клавіатури: Enter або пробіл — як клік. */
const menuKey = (fn) => (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn(); } };

/** Перекласти тест у папку: меню з папками, «Без папки» і «Нова папка…». */
function MoveMenu({ quiz, folders, onMove, onNewFolder }) {
  const anchor = useRef(null);
  const [open, setOpen] = useState(false);
  const pick = (folderId) => { setOpen(false); onMove(quiz, folderId); };
  const newFolder = () => { setOpen(false); onNewFolder(quiz); };
  const menu = useRef(null);
  // Меню відкрилось — фокус на перший пункт, щоб із клавіатури можна було одразу вибрати
  // (кадр пізніше: Popover спершу прихований, доки не стане на місце, а прихований елемент фокус не бере)
  useEffect(() => {
    if (!open) return;
    const id = requestAnimationFrame(() => menu.current?.querySelector('[role=menuitem]')?.focus());
    return () => cancelAnimationFrame(id);
  }, [open]);
  return (
    <>
      <IconButton ref={anchor} label={`Перекласти «${quiz.title}» в папку`} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <IconFolder size={18} />
      </IconButton>
      {open && (
        <Popover anchor={anchor} onClose={() => setOpen(false)} width={240}>
          <ul ref={menu} className="options" role="menu" aria-label="Перекласти в папку">
            {quiz.folder_id && <li role="menuitem" tabIndex={0} className="option option-clear" onClick={() => pick(null)} onKeyDown={menuKey(() => pick(null))}>Без папки</li>}
            {folders.filter((f) => f.id !== quiz.folder_id).map((f) => (
              <li key={f.id} role="menuitem" tabIndex={0} className="option" onClick={() => pick(f.id)} onKeyDown={menuKey(() => pick(f.id))}><span><IconFolder size={16} /> {f.name}</span></li>
            ))}
            <li role="menuitem" tabIndex={0} className="option" onClick={newFolder} onKeyDown={menuKey(newFolder)}><span><IconPlus size={16} /> Нова папка…</span></li>
          </ul>
        </Popover>
      )}
    </>
  );
}

/** Назва папки: створення (і одразу перекласти туди тест, якщо його передали) або перейменування. */
function FolderName({ folder, onClose, onDone }) {
  const [name, setName] = useState(folder?.name ?? '');
  const [run, busy] = useAction();
  const submit = async (e) => {
    e.preventDefault();
    const r = folder?.id
      ? await run(() => api(`/quizzes/folders/${folder.id}`, { method: 'PATCH', body: { name } }), 'Папку перейменовано')
      : await run(() => api('/quizzes/folders', { method: 'POST', body: { name } }), 'Папку створено');
    if (r) onDone(r);
  };
  return (
    <Modal title={folder?.id ? 'Перейменувати папку' : 'Нова папка'} onClose={onClose} narrow>
      <form className="form" onSubmit={submit}>
        <Input label="Назва папки" required autoFocus maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
        <div className="form-actions">
          <Button variant="ghost" onClick={onClose}>Назад</Button>
          <Button type="submit" busy={busy}>{folder?.id ? 'Зберегти' : 'Створити'}</Button>
        </div>
      </form>
    </Modal>
  );
}

const norm = (s) => String(s ?? '').toLocaleLowerCase('uk').trim();

/*
 * Тести (вкладка на сторінці завдань). Менеджер: модерація тестів вчителів і загальний список. Вчитель: власні тести.
 * Над списком — пошук (папки й тести) і «Нова папка». Тести розкладаються по папках перетягуванням або кнопкою з папкою;
 * папки в кожного свої. Тести на модерації в папки не потрапляють — вони окремим блоком згори.
 */
export function QuizList({ isManager }) {
  const { data, loading, error, reload } = useData('/quizzes');
  const folderData = useData('/quizzes/folders');
  const navigate = useNavigate();
  const { confirm } = useUI();
  const [run] = useAction();
  const [query, setQuery] = useState('');
  const [openId, setOpenId] = useState(null);
  const [naming, setNaming] = useState(null);
  const [drag, setDrag] = useState(null);
  const [over, setOver] = useState(null);
  if (error) return <ErrorNote text={error} onRetry={reload} />;
  if (!data) return loading ? <Loader /> : null;
  if (!data.length) {
    return <Empty icon={<IconQuiz size={36} />} title={isManager ? 'Тестів ще немає' : 'Ви ще не створили тестів'}
      action={<Button icon={<IconPlus size={18} />} onClick={() => navigate('/quizzes/new')}>Створити тест</Button>} />;
  }
  const folders = folderData.data ?? [];
  const opened = folders.find((f) => f.id === openId) ?? null;
  const refresh = () => { reload(); folderData.reload(); };

  const approve = async (z) => { if (await run(() => api(`/quizzes/${z.id}/approve`, { method: 'POST' }), 'Тест схвалено')) { reload(); notify(); } };
  const move = async (z, folderId) => {
    if ((z.folder_id ?? null) === folderId) return;
    const f = folders.find((x) => x.id === folderId);
    if (await run(() => api(`/quizzes/${z.id}/folder`, { method: 'PUT', body: { folder_id: folderId } }), f ? `Перекладено в «${f.name}»` : 'Тест поза папками')) refresh();
  };
  const removeFolder = async (f) => {
    const yes = await confirm({ title: `Видалити папку «${f.name}»?`, text: 'Тести з неї не зникнуть: вони повернуться в загальний список.', action: 'Видалити', danger: true });
    if (yes && await run(() => api(`/quizzes/folders/${f.id}`, { method: 'DELETE' }), 'Папку видалено')) { setOpenId(null); refresh(); }
  };

  // перетягування: тест — на папку або на «Усі тести» (вийняти з папки)
  const dropZone = (folderId) => ({
    onDragOver: (e) => { if (drag) { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; setOver(folderId ?? 'root'); } },
    onDragLeave: () => setOver((o) => (o === (folderId ?? 'root') ? null : o)),
    onDrop: (e) => { e.preventDefault(); const z = drag; setDrag(null); setOver(null); if (z) move(z, folderId); },
  });
  const isOver = (folderId) => over === (folderId ?? 'root');

  const pending = isManager ? data.filter((z) => z.status === 'pending') : [];
  const sortable = isManager ? data.filter((z) => z.status === 'approved') : data;
  const count = (f) => sortable.filter((z) => z.folder_id === f.id).length;
  const folderName = (z) => folders.find((f) => f.id === z.folder_id)?.name;

  const row = (z, { extra, movable = true, showFolder = false } = {}) => (
    <li key={z.id} className={`quiz-li ${movable ? 'is-movable' : ''} ${drag?.id === z.id ? 'is-dragging' : ''}`}
      draggable={movable || undefined}
      onDragStart={movable ? (e) => { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(z.id)); setDrag(z); } : undefined}
      onDragEnd={movable ? () => { setDrag(null); setOver(null); } : undefined}>
      <Link className="row row-link quiz-row" to={`/quizzes/${z.id}`} draggable={false}>
        <span className="quiz-ico"><IconQuiz size={20} /></span>
        <div className="row-main">
          <h3>{z.title}</h3>
          <p className="muted small">{[questionsWord(z.questions_count), isManager && z.author_role === 'teacher' && `автор: ${z.author_name}`, showFolder && folderName(z) && `папка «${folderName(z)}»`].filter(Boolean).join(', ')}</p>
          {z.status === 'rejected' && z.review_note && <p className="small text-red">Причина: {z.review_note}</p>}
        </div>
        {isManager && z.status === 'approved'
          ? <span className="small muted">{z.assigned_count ? `Пройшли ${z.done_count} з ${z.assigned_count}` : 'Ще нікому не відкрито'}</span>
          : <Status kind={QUIZ_STATUS[z.status][0]}>{QUIZ_STATUS[z.status][1]}</Status>}
      </Link>
      {movable && <MoveMenu quiz={z} folders={folders} onMove={move} onNewFolder={(q) => setNaming({ moveQuiz: q })} />}
      {extra}
    </li>
  );
  const folderRow = (f) => (
    <li key={`f${f.id}`} className={`quiz-li folder-li ${isOver(f.id) ? 'is-over' : ''}`} {...dropZone(f.id)}>
      <button type="button" className="row row-link quiz-row folder-row" onClick={() => { setOpenId(f.id); setQuery(''); }}>
        <span className="quiz-ico folder-ico"><IconFolder size={20} /></span>
        <div className="row-main">
          <h3>{f.name}</h3>
          <p className="muted small">{testsWord(count(f))}</p>
        </div>
      </button>
    </li>
  );

  const q = norm(query);
  let body;
  if (q) {
    const fs = folders.filter((f) => norm(f.name).includes(q));
    const zs = sortable.filter((z) => norm(z.title).includes(q));
    body = fs.length || zs.length
      ? <ul className="rows">{fs.map(folderRow)}{zs.map((z) => row(z, { showFolder: true }))}</ul>
      : <Empty icon={<IconSearch size={36} />} title="Ні папок, ні тестів не знайдено" />;
  } else if (opened) {
    const inside = sortable.filter((z) => z.folder_id === opened.id);
    body = (
      <>
        <div className="folder-head">
          <button type="button" className={`folder-back ${isOver(null) ? 'is-over' : ''}`} onClick={() => setOpenId(null)} {...dropZone(null)}>
            <IconLeft size={18} /> Усі тести
          </button>
          <h2><IconFolder size={20} /> {opened.name}</h2>
          <div className="row-actions">
            <IconButton label="Перейменувати папку" onClick={() => setNaming({ folder: opened })}><IconEdit size={18} /></IconButton>
            <IconButton label="Видалити папку" onClick={() => removeFolder(opened)}><IconTrash size={18} /></IconButton>
          </div>
        </div>
        {inside.length
          ? <ul className="rows">{inside.map((z) => row(z))}</ul>
          : <p className="muted small folder-empty">Папка порожня. Перетягніть сюди тест або перекладіть його кнопкою з папкою.</p>}
      </>
    );
  } else {
    const loose = sortable.filter((z) => !z.folder_id || !folders.some((f) => f.id === z.folder_id));
    body = (
      <>
        {pending.length > 0 && (
          <section className="hw-group moderation" aria-label="Тести на модерації">
            <h2>На модерації <span className="count">{pending.length}</span></h2>
            <ul className="rows">
              {pending.map((z) => row(z, { movable: false, extra: (
                <div className="row-actions moderation-actions">
                  <Button small icon={<IconTick size={16} />} onClick={() => approve(z)}>Схвалити</Button>
                  <Button small variant="ghost" onClick={() => navigate(`/quizzes/${z.id}`)}>Переглянути</Button>
                </div>
              ) }))}
            </ul>
          </section>
        )}
        <section className="hw-group" aria-label="Усі тести">
          {pending.length > 0 && <h2>Усі тести</h2>}
          {folders.length || loose.length
            ? <ul className="rows">{folders.map(folderRow)}{loose.map((z) => row(z))}</ul>
            : <p className="muted small">Схвалених тестів ще немає.</p>}
        </section>
      </>
    );
  }

  return (
    <>
      <div className="quiz-tools">
        <div className="people-search">
          <IconSearch size={18} />
          <input type="search" className="input" placeholder="Пошук папок і тестів" aria-label="Пошук папок і тестів"
            value={query} onChange={(e) => setQuery(e.target.value)} />
          {query && <IconButton label="Очистити пошук" onClick={() => setQuery('')}><IconClose size={18} /></IconButton>}
        </div>
        <Button variant="ghost" icon={<IconFolder size={18} />} onClick={() => setNaming({})}>Нова папка</Button>
      </div>
      {body}
      {naming && (
        <FolderName folder={naming.folder} onClose={() => setNaming(null)} onDone={async (r) => {
          const moveQuiz = naming.moveQuiz;
          setNaming(null);
          if (moveQuiz && r.id) await api(`/quizzes/${moveQuiz.id}/folder`, { method: 'PUT', body: { folder_id: r.id } }).catch(() => {});
          refresh();
        }} />
      )}
    </>
  );
}

/* Учень: тести на сторінці завдань */
/** Тести учня. standalone — окрема вкладка: із завантаженням і порожнім станом, без власного заголовка. */
export function MyQuizzes({ standalone = false }) {
  const { data, loading, error, reload } = useData('/quizzes/my');
  if (standalone && error) return <ErrorNote text={error} onRetry={reload} />;
  if (standalone && !data) return loading ? <Loader /> : null;
  if (standalone && !data.length) return <Empty icon={<IconQuiz size={36} />} title="Тестів поки немає" />;
  if (!data?.length) return null;
  const open = data.filter((a) => !a.submitted_at).length;
  const now = nowLocal();
  return (
    <section className="hw-group">
      {!standalone && <h2>Тести {open > 0 && <span className="count">{open}</span>}</h2>}
      <ul className="rows">
        {data.map((a) => (
          <li key={a.id}>
            <Link className={`row row-link quiz-row ${a.submitted_at ? '' : 'is-open'}`} to={`/tests/${a.id}`}>
              <span className="quiz-ico"><IconQuiz size={20} /></span>
              <div className="row-main">
                <h3>{a.quiz_title}</h3>
                <p className="muted small">{[a.course_title, questionsWord(a.questions_count)].filter(Boolean).join(', ')}</p>
              </div>
              {a.due_at && !a.submitted_at && <span className={`small ${a.due_at < now ? 'text-red' : 'muted'}`}>до {dateTimeShort(a.due_at)}</span>}
              <QuizState a={a} />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
