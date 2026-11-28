import { Body, Controller, Delete, Get, HttpCode, Module, Param, Post, Res } from '@nestjs/common';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { Response } from 'express';
import { Roles } from '../../common/access.js';
import { id, notFound, str } from '../../lib.js';
import { q } from '../../db.js';
import { ROOT } from '../../paths.js';

/*
 * Файли генератора сертифікатів: шаблони (PDF без змінного тексту, з підписом і печаткою) і шрифти.
 * Сертифікат збирається в браузері менеджера й ніде не зберігається. Шаблони віддаємо лише менеджеру.
 */
const DIR = path.join(ROOT, 'server', 'assets', 'certificates');
const FILES: Record<string, string> = {
  'junior.pdf': 'application/pdf',
  'middle.pdf': 'application/pdf',
  'senior.pdf': 'application/pdf',
  'Cormorant-SemiBold.ttf': 'font/ttf',
  'Cormorant-Bold.ttf': 'font/ttf',
  'Cormorant-MediumItalic.ttf': 'font/ttf',
  'Cormorant-SemiBoldItalic.ttf': 'font/ttf',
  'Onest-Regular.ttf': 'font/ttf',
  'Onest-SemiBold.ttf': 'font/ttf',
};

@Controller('certificates')
@Roles('manager')
export class CertificatesController {
  /* Свої назви програм для сертифікатів (крім курсів сайту): спільні для менеджерів. title_en — для англійської версії. */
  @Get('programs')
  programs() {
    return q('SELECT id, title, title_en FROM certificate_programs ORDER BY title');
  }

  @Post('programs')
  @HttpCode(201)
  async addProgram(@Body() body: any) {
    const row = {
      title: str(body?.title, 'Назва', { max: 120 }),
      title_en: str(body?.title_en, 'Назва англійською', { max: 120, required: false }),
    };
    const r = await q('INSERT INTO certificate_programs SET ?', [row]);
    return { id: r.insertId, ...row };
  }

  @Delete('programs/:id')
  async removeProgram(@Param('id') idValue: string) {
    const r = await q('DELETE FROM certificate_programs WHERE id = ?', [id(idValue)]);
    if (!r.affectedRows) throw notFound('Назву не знайдено');
    return { ok: true };
  }

  @Get('files/:name')
  async file(@Param('name') name: string, @Res() res: Response) {
    const type = Object.hasOwn(FILES, name) ? FILES[name] : null;
    if (!type) throw notFound('Файл не знайдено');
    const body = await readFile(path.join(DIR, name));
    res.set({ 'Content-Type': type, 'Cache-Control': 'private, max-age=86400' }).send(body);
  }
}

@Module({ controllers: [CertificatesController] })
export class CertificatesModule {}
