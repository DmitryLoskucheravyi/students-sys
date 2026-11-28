/*
 * Черга заявок у браузері. Людина одразу бачить «Дякуємо», а заявка доставляється у фоні:
 * сервер на безкоштовному хостингу міг заснути, і перший запит падає або висить до хвилини.
 * Поки заявку не прийнято, вона лежить у localStorage і повторюється: через 15 с, 1 хв, 3 хв, далі кожні 10 хв,
 * а також щойно повертається інтернет і при наступному відкритті сайту. Тиждень без успіху — заявка відкидається.
 * Кожна заявка має свій ключ: якщо сервер уже її прийняв, а відповідь загубилась, повтор не створить дубль.
 */

const STORE = 'bs-lead-queue';
export const RETRY_MS = [15e3, 60e3, 3 * 60e3, 10 * 60e3];
export const MAX_AGE_MS = 7 * 24 * 60 * 60e3;

/** Помилка, після якої повторювати марно: сервер відхилив самі дані. Збій, сон сервера, ліміт — повторюємо. */
export function isFinalError(err) {
  const s = err?.status;
  return typeof s === 'number' && s >= 400 && s < 500 && s !== 408 && s !== 429;
}

export const retryDelay = (tries) => RETRY_MS[Math.min(Math.max(tries, 1), RETRY_MS.length) - 1];

function newKey() {
  try { if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID(); } catch { /* небезпечний контекст */ }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

/**
 * Черга з підставними залежностями (для тестів): storage — як localStorage, send — відправка заявки,
 * now і setTimer — час. У браузері — createLeadQueue() без аргументів.
 */
export function createLeadQueue({ storage, send, now = () => Date.now(), setTimer = (fn, ms) => setTimeout(fn, ms) } = {}) {
  let memory = [];
  let flushing = null;
  let timer = null;

  const read = () => {
    try {
      const v = JSON.parse(storage?.getItem(STORE) ?? 'null');
      if (Array.isArray(v)) return v;
    } catch { /* сховище недоступне або битий запис */ }
    return memory;
  };
  const write = (items) => {
    memory = items;
    try {
      if (!storage) return;
      if (items.length) storage.setItem(STORE, JSON.stringify(items));
      else storage.removeItem(STORE);
    } catch { /* приватний режим: лишається в памʼяті сторінки */ }
  };

  function schedule() {
    const items = read();
    if (!items.length || timer) return;
    const wait = Math.max(0, Math.min(...items.map((i) => (i.next ?? 0) - now())));
    timer = setTimer(() => { timer = null; flush(); }, wait);
  }

  async function run() {
    for (const item of read()) {
      if (now() - item.at > MAX_AGE_MS) { write(read().filter((i) => i.key !== item.key)); continue; }
      if ((item.next ?? 0) > now()) continue;
      try {
        await send({ name: item.name, phone: item.phone, note: item.note, contact: item.contact, website: item.website, key: item.key });
        write(read().filter((i) => i.key !== item.key));
      } catch (err) {
        if (isFinalError(err)) { write(read().filter((i) => i.key !== item.key)); continue; }
        const tries = (item.tries ?? 0) + 1;
        write(read().map((i) => (i.key === item.key ? { ...i, tries, next: now() + retryDelay(tries) } : i)));
      }
    }
  }

  /** Спробувати надіслати все, чому вже час. Паралельні виклики чекають той самий прохід. */
  function flush({ force = false } = {}) {
    if (force) write(read().map((i) => ({ ...i, next: 0 })));
    flushing ??= run().finally(() => { flushing = null; schedule(); });
    return flushing;
  }

  /** Поставити заявку в чергу й одразу спробувати надіслати. */
  function add(lead) {
    write([...read(), { ...lead, key: newKey(), at: now(), tries: 0, next: 0 }]);
    return flush();
  }

  return { add, flush, pending: () => read().length };
}
