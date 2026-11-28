import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLeadQueue, isFinalError, retryDelay, MAX_AGE_MS } from '../../client/src/site/leadQueue.js';

/** Підставний світ: сховище як localStorage, ручний годинник і таймери, відправка за сценарієм. */
function world(replies = []) {
  const data = new Map();
  const storage = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), removeItem: (k) => data.delete(k) };
  const clock = { t: 1_000_000 };
  const timers = [];
  const sent = [];
  const send = async (body) => {
    sent.push(body);
    const r = replies.shift() ?? 'ok';
    if (r === 'ok') return { ok: true };
    const err = new Error('fail');
    if (typeof r === 'number') err.status = r;
    throw err;
  };
  const q = createLeadQueue({ storage, send, now: () => clock.t, setTimer: (fn, ms) => timers.push({ fn, at: clock.t + ms }) });
  /** Перемотати час і виконати таймери, яким настав час. */
  const advance = async (ms) => {
    clock.t += ms;
    for (const tm of timers.splice(0).filter((x) => { if (x.at <= clock.t) return true; timers.push(x); return false; })) await tm.fn();
    await q.flush();
  };
  return { q, sent, storage, clock, timers, advance, data };
}

const LEAD = { name: 'Олена', phone: '+380671234567', note: 'Курс: JS', website: '' };

test('успіх з першого разу: заявка надіслана один раз з ключем і прибрана з черги', async () => {
  const w = world(['ok']);
  await w.q.add(LEAD);
  assert.equal(w.sent.length, 1);
  assert.equal(w.sent[0].name, 'Олена');
  assert.match(w.sent[0].key, /^[\w-]{8,64}$/);
  assert.equal(w.q.pending(), 0);
  assert.equal(w.data.size, 0);
});

test('сервер спить: заявка лишається й повторюється з тим самим ключем, поки не пройде', async () => {
  const w = world(['net', 504, 'ok']);
  await w.q.add(LEAD);
  assert.equal(w.q.pending(), 1);
  await w.advance(5_000);
  assert.equal(w.sent.length, 1, 'раніше за 15 с не повторює');
  await w.advance(15_000);
  assert.equal(w.sent.length, 2);
  await w.advance(60_000);
  assert.equal(w.sent.length, 3);
  assert.equal(w.q.pending(), 0);
  assert.equal(new Set(w.sent.map((s) => s.key)).size, 1);
});

test('сервер відхилив дані (400): не повторюємо', async () => {
  const w = world([400]);
  await w.q.add(LEAD);
  assert.equal(w.q.pending(), 0);
});

test('ліміт заявок (429) і таймаут (408) — тимчасові: повторюємо', () => {
  assert.equal(isFinalError({ status: 429 }), false);
  assert.equal(isFinalError({ status: 408 }), false);
  assert.equal(isFinalError({ status: 502 }), false);
  assert.equal(isFinalError(new Error('Немає звʼязку')), false);
  assert.equal(isFinalError({ status: 400 }), true);
});

test('паузи між спробами: 15 с, 1 хв, 3 хв, далі 10 хв', () => {
  assert.deepEqual([1, 2, 3, 4, 9].map(retryDelay), [15e3, 60e3, 180e3, 600e3, 600e3]);
});

test('заявка переживає перезавантаження сторінки: нова черга з тим самим сховищем досилає її', async () => {
  const w = world(['net']);
  await w.q.add(LEAD);
  const sent = [];
  const q2 = createLeadQueue({ storage: w.storage, send: async (b) => { sent.push(b); }, now: () => w.clock.t, setTimer: () => {} });
  await q2.flush({ force: true });
  assert.equal(sent.length, 1);
  assert.equal(sent[0].key, w.sent[0].key);
  assert.equal(q2.pending(), 0);
});

test('заявка старша за тиждень відкидається', async () => {
  const w = world(['net']);
  await w.q.add(LEAD);
  w.clock.t += MAX_AGE_MS + 1;
  await w.q.flush({ force: true });
  assert.equal(w.q.pending(), 0);
  assert.equal(w.sent.length, 1);
});

test('без сховища (приватний режим) черга працює в памʼяті', async () => {
  const sent = [];
  let fail = true;
  const q = createLeadQueue({ storage: { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); }, removeItem() {} }, send: async (b) => { sent.push(b); if (fail) throw new Error('x'); }, setTimer: () => {} });
  await q.add(LEAD);
  assert.equal(q.pending(), 1);
  fail = false;
  await q.flush({ force: true });
  assert.equal(q.pending(), 0);
  assert.equal(sent.length, 2);
});

test('спосіб звʼязку (дзвінок / Telegram / Viber) доходить до сервера', async () => {
  const w = world(['ok']);
  await w.q.add({ ...LEAD, contact: 'telegram' });
  assert.equal(w.sent[0].contact, 'telegram');
});
