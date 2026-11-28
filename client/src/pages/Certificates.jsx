import { useEffect, useRef, useState } from 'react';
import { api, useData } from '../api.js';
import { Button, DatePicker, ErrorNote, Input, Modal, PageTools, Segmented, Select, useAction, useUI } from '../ui.jsx';
import { IconAward, IconPlus, IconTrash } from '../icons.jsx';
import { todayISO } from '../fmt.js';
import { SITE_DIRECTIONS } from '../site/directions.js';
import { LEVELS, buildPdf, buildPng, renderPdf } from './certificates/render.js';

/* Курси сайту й їхні назви англійською — для сертифіката англійською мовою */
const COURSE_EN = {
  pc: 'Computer Literacy',
  scratch: 'Scratch: Coding Through Play',
  ai: 'AI from Scratch',
  python: 'Python from Scratch',
  frontend: 'Frontend from Scratch',
  'frontend-pro': 'Frontend PRO',
  backend: 'Backend',
};
/** Назва програми: курс сайту (id напрямку) або своя назва ('own:<id>'), мовою сертифіката. */
const courseTitle = (id, lang, own = []) => {
  if (String(id).startsWith('own:')) {
    const p = own.find((x) => `own:${x.id}` === id);
    return p ? (lang === 'en' && p.title_en ? p.title_en : p.title) : '';
  }
  const d = SITE_DIRECTIONS.find((x) => x.id === id);
  if (!d) return '';
  return lang === 'en' ? COURSE_EN[id] ?? d.title : d.title;
};

/* Номер сертифіката: пропонуємо наступний після останнього виданого в цьому браузері. Нічого не зберігається на сервері. */
const COUNTER = 'cert-last-number';
const lastNumber = () => { try { return Number(localStorage.getItem(COUNTER)) || 0; } catch { return 0; } };
const suggestNumber = () => `BSS-${new Date().getFullYear()}-${String(lastNumber() + 1).padStart(4, '0')}`;
const rememberNumber = (num) => {
  const m = /-(\d+)$/.exec(num);
  if (m && Number(m[1]) > lastNumber()) try { localStorage.setItem(COUNTER, String(Number(m[1]))); } catch { /* сховище недоступне */ }
};

const SAMPLE = { uk: 'Олександра Коваленко', en: 'Oleksandra Kovalenko' };
const ddmmyyyy = (iso) => iso.split('-').reverse().join('.');
const fileName = (name, ext) => `Сертифікат ${name.trim() || 'учня'}.${ext}`.replace(/[\/:*?"<>|]+/g, ' ');

function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Генератор сертифікатів: заповнити, подивитись і скачати PNG і PDF. Нічого не зберігається. */
export default function Certificates() {
  const [lang, setLang] = useState('uk');
  const [level, setLevel] = useState('junior');
  const [gender, setGender] = useState('f');
  const [name, setName] = useState(SAMPLE.uk);
  const [course, setCourse] = useState('scratch');
  const [date, setDate] = useState(todayISO());
  const [number, setNumber] = useState(suggestNumber);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const canvas = useRef(null);
  const box = useRef(null);
  const { toast, confirm } = useUI();

  const programs = useData('/certificates/programs');
  const own = programs.data ?? [];
  const [adding, setAdding] = useState(false);
  const [runProg] = useAction();
  const data = { lang, level, gender, name, course: courseTitle(course, lang, own), date: date ? ddmmyyyy(date) : '', number };
  const ownSelected = String(course).startsWith('own:') ? own.find((x) => `own:${x.id}` === course) : null;
  const removeOwn = async () => {
    if (!ownSelected || !(await confirm({ title: `Видалити назву «${ownSelected.title}»?`, text: 'Видані сертифікати це не зачепить: вони ніде не зберігаються.', action: 'Видалити', danger: true }))) return;
    if (await runProg(() => api(`/certificates/programs/${ownSelected.id}`, { method: 'DELETE' }), 'Назву видалено')) { setCourse('scratch'); programs.reload(); }
  };
  const key = JSON.stringify(data);

  // Прев'ю: той самий PDF, намальований під ширину блоку. Перемальовуємо з невеликою паузою після змін.
  useEffect(() => {
    let alive = true;
    const timer = setTimeout(async () => {
      try {
        const bytes = await buildPdf(data);
        if (!alive || !canvas.current) return;
        const w = Math.min(1800, Math.round((box.current?.clientWidth || 800) * Math.min(window.devicePixelRatio || 1, 2)));
        await renderPdf(bytes, canvas.current, w);
        if (alive) setError('');
      } catch (e) {
        if (alive) setError(e.message || 'Не вдалося показати сертифікат');
      }
    }, 250);
    return () => { alive = false; clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const switchLang = (v) => {
    setLang(v);
    if (name.trim() === SAMPLE[lang]) setName(SAMPLE[v]); // приклад імені — тією ж мовою, що й сертифікат
  };

  const issue = async (e) => {
    e.preventDefault();
    if (name.trim().length < 2) { setError("Вкажіть ім'я та прізвище"); return; }
    setBusy(true);
    try {
      const bytes = await buildPdf(data);
      download(new Blob([bytes], { type: 'application/pdf' }), fileName(name, 'pdf'));
      download(await buildPng(bytes), fileName(name, 'png'));
      rememberNumber(number.trim());
      toast('Сертифікат видано: PDF і PNG завантажено');
      setNumber(suggestNumber());
    } catch (err) {
      setError(err.message || 'Не вдалося зібрати сертифікат');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageTools title="Сертифікати" />
      <div className="cert">
        <form className="form cert-form" onSubmit={issue}>
          <Segmented label="Мова" value={lang} onChange={switchLang} options={[{ value: 'uk', label: 'Українська' }, { value: 'en', label: 'English' }]} />
          <Segmented label="Рівень" value={level} onChange={setLevel} options={LEVELS.map((l) => ({ value: l.id, label: l.label }))} />
          {lang === 'uk' && (
            <Segmented label="Стать" value={gender} onChange={setGender} options={[{ value: 'm', label: 'Хлопець' }, { value: 'f', label: 'Дівчина' }]} />
          )}
          <Input label="Ім'я та прізвище" required maxLength={60} value={name} onChange={(e) => setName(e.target.value)}
            hint={lang === 'en' ? 'Латиницею, як у документах' : undefined} />
          <Select label="Курс або програма" value={course} onChange={(v) => v && setCourse(v)}
            options={[
              ...SITE_DIRECTIONS.map((d) => ({ value: d.id, label: courseTitle(d.id, lang) })),
              ...own.map((p) => ({ value: `own:${p.id}`, label: courseTitle(`own:${p.id}`, lang, own), hint: 'своя назва' })),
            ]} />
          <div className="cert-own">
            <Button variant="ghost" small icon={<IconPlus size={16} />} onClick={() => setAdding(true)}>Своя назва</Button>
            {ownSelected && <Button variant="ghost" small icon={<IconTrash size={16} />} onClick={removeOwn}>Видалити цю назву</Button>}
          </div>
          <div className="form-row">
            <DatePicker label="Дата" value={date} onChange={(v) => v && setDate(v)} />
            <Input label="Номер" maxLength={30} value={number} onChange={(e) => setNumber(e.target.value)} />
          </div>
          {error && <ErrorNote text={error} />}
          <div className="form-actions start">
            <Button type="submit" busy={busy} icon={<IconAward size={18} />}>Видати</Button>
          </div>
          <p className="muted small">Скачаються два файли: PDF для друку і PNG. Сертифікат ніде не зберігається.</p>
        </form>
        <div className="cert-preview" ref={box}>
          <canvas ref={canvas} role="img" aria-label="Попередній перегляд сертифіката" />
        </div>
      </div>
      {adding && (
        <ProgramForm onClose={() => setAdding(false)}
          onDone={(p) => { setAdding(false); programs.reload(); setCourse(`own:${p.id}`); }} />
      )}
    </>
  );
}

/** Нова своя назва програми: українською і, за бажання, англійською (для сертифіката англійською). */
function ProgramForm({ onClose, onDone }) {
  const [title, setTitle] = useState('');
  const [titleEn, setTitleEn] = useState('');
  const [run, busy] = useAction();
  const submit = async (e) => {
    e.preventDefault();
    const p = await run(() => api('/certificates/programs', { method: 'POST', body: { title, title_en: titleEn } }), 'Назву додано');
    if (p) onDone(p);
  };
  return (
    <Modal title="Своя назва програми" onClose={onClose} narrow>
      <form className="form" onSubmit={submit}>
        <Input label="Назва" required maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} hint="Наприклад: Літній інтенсив з Python" />
        <Input label="Назва англійською" maxLength={120} value={titleEn} onChange={(e) => setTitleEn(e.target.value)} hint="Необов'язково: для сертифіката англійською" />
        <div className="form-actions">
          <Button variant="ghost" onClick={onClose}>Назад</Button>
          <Button type="submit" busy={busy}>Додати</Button>
        </div>
      </form>
    </Modal>
  );
}
