import { Controller, Get, Module, Param, Res } from '@nestjs/common';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { Response } from 'express';
import { Roles } from '../../common/access.js';
import { notFound } from '../../lib.js';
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
