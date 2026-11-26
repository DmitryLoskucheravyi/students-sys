import { useState } from 'react';
import { api, useData } from '../api.js';
import { Button, Collapse, Empty, ErrorNote, IconButton, Input, Linkify, Loader, Modal, PageTools, Textarea, useAction, useUI } from '../ui.jsx';
import { IconDown, IconEdit, IconNote, IconPlus, IconTrash } from '../icons.jsx';
import { dateTimeShort } from '../fmt.js';

/* Які замітки розгорнуті — памʼятає браузер, щоб після оновлення сторінки все лишилось як було. */
const OPEN_KEY = 'notes-open';
const readOpen = () => {
  try { return new Set(JSON.parse(localStorage.getItem(OPEN_KEY) || '[]')); } catch { return new Set(); }
};
const saveOpen = (set) => {
  try { localStorage.setItem(OPEN_KEY, JSON.stringify([...set])); } catch { /* сховище недоступне */ }
};

const when = (dt) => dateTimeShort(String(dt).replace('T', ' '));

/** Замітки менеджерів: назва й опис, кожну можна згорнути чи розгорнути. Список спільний для всіх менеджерів. */
export default function Notes() {
  const { data, loading, error, reload } = useData('/notes');
  const [open, setOpenState] = useState(readOpen);
  const [form, setForm] = useState(null); // null — закрита, {} — нова, замітка — редагування
  const [run] = useAction();
  const { confirm } = useUI();

  const setOpen = (next) => { setOpenState(next); saveOpen(next); };
  const toggle = (n) => {
    const next = new Set(open);
    if (next.has(n.id)) next.delete(n.id); else next.add(n.id);
    setOpen(next);
  };
  const allOpen = data?.length > 0 && data.every((n) => open.has(n.id));

  const remove = async (n) => {
    if (!(await confirm({ title: `Видалити замітку «${n.title}»?`, action: 'Видалити', danger: true }))) return;
    if (await run(() => api(`/notes/${n.id}`, { method: 'DELETE' }), 'Замітку видалено')) reload();
  };

  return (
    <>
      <PageTools title="Замітки">
        {data?.length > 1 && (
          <Button variant="ghost" onClick={() => setOpen(allOpen ? new Set() : new Set(data.map((n) => n.id)))}>
            {allOpen ? 'Згорнути всі' : 'Розгорнути всі'}
          </Button>
        )}
        <Button icon={<IconPlus size={18} />} onClick={() => setForm({})}>Нова замітка</Button>
      </PageTools>
      {error && <ErrorNote text={error} onRetry={reload} />}
      {!data && loading && <Loader />}
      {data && !data.length && (
        <Empty icon={<IconNote size={36} />} title="Заміток ще немає"
          action={<Button icon={<IconPlus size={18} />} onClick={() => setForm({})}>Нова замітка</Button>} />
      )}
      {data?.length > 0 && (
        <ul className="rows notes">
          {data.map((n) => {
            const isOpen = open.has(n.id);
            const bodyId = `note-body-${n.id}`;
            return (
              <li key={n.id} className={`note ${isOpen ? 'is-open' : ''}`}>
                <div className="note-head">
                  <button type="button" className="note-toggle" aria-expanded={isOpen} aria-controls={bodyId} onClick={() => toggle(n)}>
                    <IconDown size={18} className="chev" />
                    <span className="note-title">{n.title}</span>
                  </button>
                  <div className="row-actions">
                    <IconButton label={`Редагувати замітку «${n.title}»`} onClick={() => setForm(n)}><IconEdit size={20} /></IconButton>
                    <IconButton label={`Видалити замітку «${n.title}»`} onClick={() => remove(n)}><IconTrash size={20} /></IconButton>
                  </div>
                </div>
                <Collapse open={isOpen}>
                  <div className="note-body" id={bodyId}>
                    {n.body ? <p className="note-text"><Linkify text={n.body} /></p> : <p className="muted small">Без опису</p>}
                    <p className="muted small">
                      {[n.author_name, n.updated_at !== n.created_at ? `змінено ${when(n.updated_at)}` : when(n.created_at)].filter(Boolean).join(', ')}
                    </p>
                  </div>
                </Collapse>
              </li>
            );
          })}
        </ul>
      )}
      {form && (
        <NoteForm note={form.id ? form : null} onClose={() => setForm(null)}
          onDone={(saved) => {
            setForm(null);
            // Щойно створену чи змінену замітку показуємо розгорнутою
            if (saved?.id && !open.has(saved.id)) setOpen(new Set([...open, saved.id]));
            reload();
          }} />
      )}
    </>
  );
}

function NoteForm({ note, onClose, onDone }) {
  const [title, setTitle] = useState(note?.title ?? '');
  const [body, setBody] = useState(note?.body ?? '');
  const [run, busy] = useAction();
  const submit = async (e) => {
    e.preventDefault();
    const saved = await run(
      () => api(note ? `/notes/${note.id}` : '/notes', { method: note ? 'PATCH' : 'POST', body: { title, body } }),
      note ? 'Зміни збережено' : 'Замітку створено'
    );
    if (saved) onDone(saved);
  };
  return (
    <Modal title={note ? 'Редагувати замітку' : 'Нова замітка'} onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <Input label="Назва" required maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} />
        <Textarea label="Опис" hint="Необов'язково" rows={8} maxLength={5000} value={body} onChange={(e) => setBody(e.target.value)} />
        <div className="form-actions">
          <Button variant="ghost" onClick={onClose}>Назад</Button>
          <Button type="submit" busy={busy}>{note ? 'Зберегти' : 'Створити'}</Button>
        </div>
      </form>
    </Modal>
  );
}
