import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  createRoleSchema,
  setRolePermissionsSchema,
  updateRoleSchema,
  uuidSchema,
  type CreateRoleInput,
  type SetRolePermissionsInput,
  type UpdateRoleInput,
} from '@yduoc/shared';
import { RequirePermissions } from '../../common/decorators/auth.decorators.js';
import { RolesService } from './roles.service.js';

@ApiTags('admin / roles')
@Controller('admin')
export class RolesController {
  constructor(private readonly service: RolesService) {}

  @Get('roles')
  @RequirePermissions('role:read')
  @ApiOperation({ summary: 'Vai trò + permissions + số tài khoản' })
  async list() {
    return { data: await this.service.list() };
  }

  @Get('permissions')
  @RequirePermissions('role:read')
  async permissions() {
    return { data: await this.service.permissions() };
  }

  @Post('roles')
  @RequirePermissions('role:manage')
  async create(@Body({ schema: createRoleSchema }) body: CreateRoleInput) {
    return { data: await this.service.create(body) };
  }

  @Patch('roles/:id')
  @RequirePermissions('role:manage')
  @ApiOperation({ summary: 'Sửa tên / mô tả (không sửa code, level)' })
  async update(
    @Param('id', { schema: uuidSchema }) id: string,
    @Body({ schema: updateRoleSchema }) body: UpdateRoleInput,
  ) {
    return { data: await this.service.update(id, body) };
  }

  @Put('roles/:id/permissions')
  @RequirePermissions('role:manage')
  @ApiOperation({ summary: 'Thay ma trận quyền của vai trò' })
  async setPermissions(
    @Param('id', { schema: uuidSchema }) id: string,
    @Body({ schema: setRolePermissionsSchema }) body: SetRolePermissionsInput,
  ) {
    return { data: await this.service.setPermissions(id, body) };
  }

  @Delete('roles/:id')
  @HttpCode(204)
  @RequirePermissions('role:manage')
  async remove(@Param('id', { schema: uuidSchema }) id: string): Promise<void> {
    await this.service.remove(id);
  }
}
