import { createHash, timingSafeEqual } from 'node:crypto';
import { q } from './db.js';

/**
 * Бот для заявок із сайту. Токен лише в змінній середовища TELEGRAM_BOT_TOKEN.
 * Адміністратор — той, хто першим написав боту /start. Він закріплюється назавжди (таблиця telegram_admin),
 * і заявки приходять лише йому. Інші на /start отримують відмову.
 * Змінити адміна можна лише в базі: DELETE FROM telegram_admin, після чого знову діє «хто перший».
 */

const token = () => process.env.TELEGRAM_BOT_TOKEN || '';
// TELEGRAM_API_BASE — лише для тестів (підставний Telegram), у проді завжди справжній.
const apiBase = () => process.env.TELEGRAM_API_BASE || 'https://api.telegram.org';

export const WEBHOOK_PATH = '/api/site/telegram';

/** Секрет вебхука: Telegram ставить його в заголовок кожного запиту. Похідний від токена, окремо не зберігається. */
export function webhookSecret(): string {
  return token() ? createHash('sha256').update(`webhook:${token()}`).digest('hex') : '';
}

export function validWebhookSecret(header: unknown): boolean {
  const expected = webhookSecret();
  if (!expected || typeof header !== 'string' || header.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(header), Buffer.from(expected));
}

async function call(method: string, body: object): Promise<boolean> {
  if (!token()) return false;
  try {
    const res = await fetch(`${apiBase()}/bot${token()}/${method}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(6000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

async function adminChat(): Promise<string | null> {
  const [row] = await q('SELECT chat_id FROM telegram_admin WHERE id = 1');
  return row ? String(row.chat_id) : null;
}

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Заявка адміну. Без бота чи адміна, або при збої заявка все одно лишається в базі й видна в кабінеті. */
const CONTACT_NAME = { call: 'дзвінок', telegram: 'Telegram', viber: 'Viber' } as const;

export async function sendLead(lead: { name: string; phone: string; note: string | null; contact?: keyof typeof CONTACT_NAME | null }): Promise<boolean> {
  if (!token()) return false;
  const chat = await adminChat();
  if (!chat) return false;
  const text = [
    '<b>Нова заявка з сайту</b>',
    `👤 ${escapeHtml(lead.name)}`,
    `📞 <a href="tel:${lead.phone}">${lead.phone}</a>`,
    lead.contact ? `✉️ Зручніше: ${CONTACT_NAME[lead.contact]}` : null,
    lead.note ? `💬 ${escapeHtml(lead.note)}` : null,
  ].filter(Boolean).join('\n');
  return call('sendMessage', { chat_id: chat, text, parse_mode: 'HTML', disable_web_page_preview: true });
}

/**
 * Оновлення від Telegram. Відповідь іде прямо у відповіді на вебхук (method: sendMessage), без окремого запиту.
 * Реагуємо лише на /start в особистому чаті; решту мовчки пропускаємо.
 */
export async function handleUpdate(update: any): Promise<object> {
  const msg = update?.message;
  const chat = msg?.chat;
  if (!chat || chat.type !== 'private' || typeof msg.text !== 'string' || !/^\/start(\s|@|$)/.test(msg.text)) return {};
  const name = [chat.first_name, chat.last_name].filter(Boolean).join(' ') || chat.username || null;
  // Рядок з id = 1 може бути лише один: першим /start займає його, решта нічого не змінюють.
  const claimed = await q('INSERT IGNORE INTO telegram_admin (id, chat_id, name) VALUES (1, ?, ?)', [chat.id, name ? String(name).slice(0, 120) : null]);
  const admin = await adminChat();
  const text = admin !== String(chat.id)
    ? 'Це службовий бот школи Be Smart School. Записатися на заняття можна на сайті школи.'
    : claimed.affectedRows
      ? 'Готово: ви адміністратор бота. Сюди приходитимуть заявки з сайту.'
      : 'Ви вже адміністратор. Заявки з сайту приходять сюди.';
  return { method: 'sendMessage', chat_id: chat.id, text };
}

/**
 * Після запуску сервера: каже Telegram, куди слати оновлення. Адреса — TELEGRAM_WEBHOOK_URL або
 * публічна адреса сервісу, яку Render дає сам (RENDER_EXTERNAL_URL). Локально й у тестах нічого не робить.
 */
export async function registerWebhook(): Promise<void> {
  const base = process.env.TELEGRAM_WEBHOOK_URL || process.env.RENDER_EXTERNAL_URL;
  if (!token() || !base) return;
  const ok = await call('setWebhook', {
    url: `${base.replace(/\/+$/, '')}${WEBHOOK_PATH}`,
    secret_token: webhookSecret(),
    allowed_updates: ['message'],
  });
  if (!ok) console.warn('Telegram: не вдалося підключити вебхук бота');
}
