import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';
import { CurrentUser, Roles } from '../../common/access.js';
import type { User } from '../../common/auth.js';
import { NotesService } from './notes.service.js';

@Controller('notes')
@Roles('manager')
export class NotesController {
  constructor(private readonly notes: NotesService) {}

  @Get()
  list() {
    return this.notes.list();
  }

  @Post()
  @HttpCode(201)
  create(@CurrentUser() user: User, @Body() body: any) {
    return this.notes.create(user, body);
  }

  @Patch(':id')
  update(@Param('id') idValue: string, @Body() body: any) {
    return this.notes.update(idValue, body);
  }

  @Delete(':id')
  remove(@Param('id') idValue: string) {
    return this.notes.remove(idValue);
  }
}
