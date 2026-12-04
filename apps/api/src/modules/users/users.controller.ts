import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  adminUserListQuerySchema,
  createUserSchema,
  updateUserSchema,
  uuidSchema,
  type AdminUserListQuery,
  type CreateUserInput,
  type UpdateUserInput,
} from '@yduoc/shared';
import { RequirePermissions } from '../../common/decorators/auth.decorators.js';
import { UsersService } from './users.service.js';

@ApiTags('admin / users')
@Controller('admin/users')
export class UsersController {
  constructor(private readonly service: UsersService) {}

  @Get()
  @RequirePermissions('user:read')
  list(@Query({ schema: adminUserListQuerySchema }) query: AdminUserListQuery) {
    return this.service.list(query);
  }

  @Get(':id')
  @RequirePermissions('user:read')
  async get(@Param('id', { schema: uuidSchema }) id: string) {
    return { data: await this.service.get(id) };
  }

  @Post()
  @RequirePermissions('user:create')
  @ApiOperation({ summary: 'Tạo tài khoản (role USER; gán role ở GĐ3)' })
  async create(@Body({ schema: createUserSchema }) body: CreateUserInput) {
    return { data: await this.service.create(body) };
  }

  @Patch(':id')
  @RequirePermissions('user:update')
  async update(
    @Param('id', { schema: uuidSchema }) id: string,
    @Body({ schema: updateUserSchema }) body: UpdateUserInput,
  ) {
    return { data: await this.service.update(id, body) };
  }

  @Delete(':id')
  @HttpCode(204)
  @RequirePermissions('user:delete')
  async remove(@Param('id', { schema: uuidSchema }) id: string): Promise<void> {
    await this.service.remove(id);
  }
}
