/*
 * Генератор сертифіката. PDF збирається поверх шаблону (вектор: рамки, візерунки, підпис, печатка — з макета),
 * текст пишеться тими самими шрифтами, що в макеті, з тими ж розмірами, кольорами й розрядкою.
 * PNG — рендер цього ж PDF у високій роздільності, тож обидва файли однакові.
 * Координати — пункти PDF (сторінка 842.88 × 595.92, A4 альбомна), y — базова лінія від верху.
 */
import { PDFDocument, rgb } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';

export const LEVELS = [
  { id: 'junior', label: 'Junior', color: '#1e6b45' },
  { id: 'middle', label: 'Middle', color: '#2f2172' },
  { id: 'senior', label: 'Senior', color: '#7a5512' },
];

const INK = '#1f1a3a';
const SOFT = '#5a5470';
const MUTED = '#6a6585';

/** Тексти шаблону двома мовами. Ім'я й курс вписує менеджер. */
export const TEXT = {
  uk: {
    title: 'СЕРТИФІКАТ',
    level: (l) => `РІВЕНЬ · ${l.toUpperCase()}`,
    certify: 'засвідчує, що',
    done: (gender) => `успішно ${gender === 'm' ? 'завершив' : 'завершила'} навчання за програмою`,
    course: (c) => `«${c}»`,
    director: 'Лоскучерявий Дмитро Віталійович',
    directorRole: 'директор школи',
  },
  en: {
    title: 'CERTIFICATE',
    level: (l) => `LEVEL · ${l.toUpperCase()}`,
    certify: 'this is to certify that',
    done: () => 'has successfully completed the program',
    course: (c) => `“${c}”`,
    director: 'Dmytro Loskucheriavyi',
    directorRole: 'School Director',
  },
};

// Вісь симетрії макета (на 0.42 пт правіше за середину сторінки) — так текст лягає точно як в оригіналі
const CENTER = 421.86;
const FONT_FILES = {
  title: 'Cormorant-SemiBold.ttf',
  bold: 'Cormorant-Bold.ttf',
  italic: 'Cormorant-MediumItalic.ttf',
  name: 'Cormorant-SemiBoldItalic.ttf',
  sans: 'Onest-Regular.ttf',
  sansBold: 'Onest-SemiBold.ttf',
};

const cache = new Map();
const load = (name) => {
  if (!cache.has(name)) {
    cache.set(name, fetch(`/api/certificates/files/${name}`).then((r) => {
      if (!r.ok) throw new Error(r.status === 401 || r.status === 403 ? 'Немає доступу до шаблонів' : 'Не вдалося завантажити шаблон');
      return r.arrayBuffer();
    }).catch((e) => { cache.delete(name); throw e; }));
  }
  return cache.get(name);
};

const color = (hex) => rgb(parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255);

/**
 * Збирає PDF сертифіката. d: { level, lang, gender: 'm' | 'f', name, course, date: 'дд.мм.рррр', number }.
 * Повертає байти PDF.
 */
export async function buildPdf(d) {
  const t = TEXT[d.lang] ?? TEXT.uk;
  const level = LEVELS.find((l) => l.id === d.level) ?? LEVELS[0];
  const [tplBytes, ...fontBytes] = await Promise.all([load(`${level.id}.pdf`), ...Object.values(FONT_FILES).map(load)]);

  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  doc.setTitle(`${t.title}: ${d.name}`);
  doc.setAuthor('Be Smart School');
  doc.setCreator('Be Smart School');
  const [tpl] = await doc.embedPdf(tplBytes);
  const page = doc.addPage([tpl.width, tpl.height]);
  page.drawPage(tpl, { x: 0, y: 0 });
  const H = tpl.height;

  const fonts = {};
  const keys = Object.keys(FONT_FILES);
  for (let i = 0; i < keys.length; i++) fonts[keys[i]] = await doc.embedFont(fontBytes[i], { subset: true });

  /**
   * Текст по центру (або від x) з розрядкою ls; якщо ширший за max — зменшуємо кегль.
   * Літери ставимо самі за розкладкою шрифту: так працює кернінг пар («АТ», «Ко»), який pdf-lib сам не застосовує.
   */
  const text = (str, { font, size, y, fill, ls = 0, x = null, max = Infinity }) => {
    if (!str) return;
    const f = fonts[font];
    const kit = f.embedder.font;
    const chars = [...str];
    const run = kit.layout(str, { liga: false, dlig: false, calt: false });
    // Без лігатур гліфів стільки ж, скільки символів; інакше — звичайний рядок без кернінгу
    const kerned = run.glyphs.length === chars.length;
    const adv = kerned
      ? run.positions.map((p) => p.xAdvance / kit.unitsPerEm)
      : chars.map((c) => f.widthOfTextAtSize(c, 1));
    const widthAt = (s) => adv.reduce((sum, a) => sum + a * s, 0) + ls * (s / size) * (chars.length - 1);
    let s = size;
    if (widthAt(s) > max) s = size * (max / widthAt(size));
    const spacing = ls * (s / size);
    let cx = x ?? CENTER - widthAt(s) / 2;
    const opts = { y: H - y, size: s, font: f, color: color(fill) };
    chars.forEach((c, i) => {
      if (c !== ' ') page.drawText(c, { ...opts, x: cx });
      cx += adv[i] * s + spacing;
    });
  };

  text(t.title, { font: 'title', size: 52.5, y: 138, fill: INK, ls: 8.4, max: 560 });
  text(t.level(level.label), { font: 'sansBold', size: 9.38, y: 168.8, fill: level.color, ls: 3.94, max: 160 });
  text(t.certify, { font: 'italic', size: 16.5, y: 209.2, fill: SOFT });
  text(d.name.trim(), { font: 'name', size: 46.5, y: 256.5, fill: level.color, max: 470 });
  text(t.done(d.gender), { font: 'sans', size: 10.5, y: 297, fill: SOFT, ls: 0.21, max: 470 });
  text(t.course(d.course.trim()), { font: 'bold', size: 22.5, y: 324, fill: INK, max: 470 });
  text(d.date, { font: 'title', size: 19.5, y: 528.8, fill: INK, ls: 1.17, max: 88 });
  if (d.number.trim()) text(`№ ${d.number.trim()}`, { font: 'sans', size: 8.25, y: 548.2, fill: MUTED, ls: 0.98, max: 200 });
  text(t.director, { font: 'sansBold', size: 9.38, y: 538.5, fill: INK, x: 98.2, max: 200 });
  text(t.directorRole, { font: 'sans', size: 8.25, y: 551.2, fill: MUTED, x: 98.2 });

  return doc.save();
}

let pdfjs = null;
async function getPdfjs() {
  if (!pdfjs) {
    const [lib, worker] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')]);
    lib.GlobalWorkerOptions.workerSrc = worker.default;
    pdfjs = lib;
  }
  return pdfjs;
}

/** Малює першу сторінку PDF на canvas шириною width пікселів. */
export async function renderPdf(bytes, canvas, width) {
  const lib = await getPdfjs();
  const task = lib.getDocument({ data: bytes.slice(), isEvalSupported: false });
  const pdf = await task.promise;
  try {
    const p = await pdf.getPage(1);
    const base = p.getViewport({ scale: 1 });
    const viewport = p.getViewport({ scale: width / base.width });
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext('2d');
    await p.render({ canvas, canvasContext: ctx, viewport, background: '#ffffff' }).promise;
    return canvas;
  } finally {
    task.destroy();
  }
}

/* PNG: 400 dpi (4683 × 3311 px). Більше браузери (Safari) не дозволяють для одного полотна. */
export const PNG_WIDTH = Math.round((842.88 / 72) * 400);

export async function buildPng(bytes) {
  const canvas = document.createElement('canvas');
  await renderPdf(bytes, canvas, PNG_WIDTH);
  const blob = await new Promise((res) => canvas.toBlob(res, 'image/png'));
  canvas.width = 0; canvas.height = 0;
  if (!blob) throw new Error('Не вдалося зібрати PNG');
  return blob;
}
