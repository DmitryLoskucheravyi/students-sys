import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { Roles } from '../../common/access.js';
import { UsersService } from './users.service.js';

@Controller('users')
@Roles('manager')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  list(@Query('role') role: unknown) {
    return this.users.list(role);
  }

  /** Картка людини для менеджера: курси, абонементи, відвідування, ДЗ, тести, найближче заняття. */
  @Get(':id/overview')
  overview(@Param('id') idValue: string) {
    return this.users.overview(idValue);
  }

  @Post()
  @HttpCode(201)
  create(@Body() body: any) {
    return this.users.create(body);
  }

  @Patch(':id')
  update(@Param('id') idValue: string, @Body() body: any) {
    return this.users.update(idValue, body);
  }

  @Post(':id/password')
  @HttpCode(200)
  resetPassword(@Param('id') idValue: string, @Body() body: any) {
    return this.users.resetPassword(idValue, body?.password);
  }
}
