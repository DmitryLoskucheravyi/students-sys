import { Injectable } from '@nestjs/common';
import { q } from '../../db.js';
import { id, notFound, str } from '../../lib.js';
import type { User } from '../../common/auth.js';

/** Опис замітки: до 5000 символів, необовʼязковий. */
const BODY_MAX = 5000;

const NOTE_SELECT = `SELECT n.id, n.title, n.body, n.created_at, n.updated_at, n.author_id, u.name AS author_name
  FROM notes n LEFT JOIN users u ON u.id = n.author_id`;

function parseNote(b: any) {
  return {
    title: str(b.title, 'Назва', { max: 120 }),
    body: str(b.body, 'Опис', { max: BODY_MAX, required: false }),
  };
}

/** Замітки менеджерів: спільний список, свіжіші зверху. */
@Injectable()
export class NotesService {
  list() {
    return q(`${NOTE_SELECT} ORDER BY n.updated_at DESC, n.id DESC`);
  }

  async create(user: User, body: any) {
    const r = await q('INSERT INTO notes SET ?', [{ ...parseNote(body ?? {}), author_id: user.id }]);
    return (await q(`${NOTE_SELECT} WHERE n.id = ?`, [r.insertId]))[0];
  }

  async update(idValue: unknown, body: any) {
    const noteId = id(idValue);
    const [cur] = await q('SELECT title, body FROM notes WHERE id = ?', [noteId]);
    if (!cur) throw notFound('Замітку не знайдено');
    await q('UPDATE notes SET ? WHERE id = ?', [parseNote({ ...cur, ...(body ?? {}) }), noteId]);
    return (await q(`${NOTE_SELECT} WHERE n.id = ?`, [noteId]))[0];
  }

  async remove(idValue: unknown) {
    await q('DELETE FROM notes WHERE id = ?', [id(idValue)]);
    return { ok: true };
  }
}
