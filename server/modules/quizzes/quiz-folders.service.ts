import { Injectable } from '@nestjs/common';
import { q, tx } from '../../db.js';
import { bad, conflict, id, notFound, str } from '../../lib.js';
import type { User } from '../../common/auth.js';
import { QuizRepository } from './quiz.repository.js';
import { assertAuthor } from './quiz-policy.js';

/*
 * Папки тестів. Кожен (менеджер чи вчитель) має власні папки й розкладає в них тести, які бачить у своєму списку.
 * Тест у папках одного користувача лежить щонайбільше в одній; у папках іншого — незалежно.
 * Видалення папки не видаляє тести: вони повертаються в загальний список.
 */
const MAX_FOLDERS = 100;

@Injectable()
export class QuizFoldersService {
  constructor(private readonly repo: QuizRepository) {}

  list(user: User) {
    return q(
      `SELECT f.id, f.name, (SELECT COUNT(*) FROM quiz_folder_items i WHERE i.folder_id = f.id) AS quizzes_count
         FROM quiz_folders f WHERE f.owner_id = ? ORDER BY f.name, f.id`,
      [user.id]
    );
  }

  private async own(user: User, folderId: number) {
    const [f] = await q('SELECT id, name FROM quiz_folders WHERE id=? AND owner_id=?', [folderId, user.id]);
    if (!f) throw notFound('Папку не знайдено');
    return f;
  }

  private async assertFree(user: User, name: string, except = 0) {
    const [same] = await q('SELECT id FROM quiz_folders WHERE owner_id=? AND name=? AND id<>?', [user.id, name, except]);
    if (same) throw conflict('Папка з такою назвою вже є');
  }

  async create(user: User, body: any) {
    const name = str(body?.name, 'Назва папки', { max: 80 });
    const [{ n }] = await q('SELECT COUNT(*) n FROM quiz_folders WHERE owner_id=?', [user.id]);
    if (n >= MAX_FOLDERS) throw bad(`Не більше ${MAX_FOLDERS} папок`);
    await this.assertFree(user, name);
    const r: any = await q('INSERT INTO quiz_folders (owner_id, name) VALUES (?,?)', [user.id, name]);
    return { id: r.insertId, name, quizzes_count: 0 };
  }

  async rename(user: User, folderValue: unknown, body: any) {
    const f = await this.own(user, id(folderValue));
    const name = str(body?.name, 'Назва папки', { max: 80 });
    await this.assertFree(user, name, f.id);
    await q('UPDATE quiz_folders SET name=? WHERE id=?', [name, f.id]);
    return { ok: true };
  }

  async remove(user: User, folderValue: unknown) {
    const f = await this.own(user, id(folderValue));
    await q('DELETE FROM quiz_folders WHERE id=?', [f.id]);
    return { ok: true };
  }

  /** Перекласти тест у свою папку (folder_id) або повернути в загальний список (null). */
  async move(user: User, quizValue: unknown, body: any) {
    const quiz = await this.repo.quiz(id(quizValue));
    assertAuthor(user, quiz, { edit: false });
    const raw = body?.folder_id;
    const folder = raw === null || raw === undefined || raw === '' ? null : await this.own(user, id(raw, 'folder_id'));
    await tx(async (t) => {
      await t('DELETE i FROM quiz_folder_items i JOIN quiz_folders f ON f.id = i.folder_id WHERE i.quiz_id=? AND f.owner_id=?', [quiz.id, user.id]);
      if (folder) await t('INSERT INTO quiz_folder_items (folder_id, quiz_id) VALUES (?,?)', [folder.id, quiz.id]);
    });
    return { ok: true, folder_id: folder?.id ?? null };
  }
}
