import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  adminUserListQuerySchema,
  assignRolesSchema,
  createUserSchema,
  lockUserSchema,
  updateProfileSchema,
  updateUserSchema,
  userActivityQuerySchema,
  uuidSchema,
  type AdminUserListQuery,
  type AssignRolesInput,
  type CreateUserInput,
  type LockUserInput,
  type PaginationQuery,
  type UpdateProfileInput,
  type UpdateUserInput,
} from '@yduoc/shared';
import type { AuthUser } from '../../common/context/request-context.js';
import {
  CurrentUser,
  RequireAuth,
  RequirePermissions,
} from '../../common/decorators/auth.decorators.js';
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

  @Get(':id/activity')
  @RequirePermissions('user:read', 'audit:read')
  @ApiOperation({ summary: 'Lịch sử hoạt động (audit log do user thực hiện)' })
  activity(
    @Param('id', { schema: uuidSchema }) id: string,
    @Query({ schema: userActivityQuerySchema }) query: PaginationQuery,
  ) {
    return this.service.activity(id, query);
  }

  @Post()
  @RequirePermissions('user:create')
  @ApiOperation({
    summary: 'Tạo tài khoản; không có password → gửi email mời đặt mật khẩu',
  })
  async create(
    @CurrentUser() actor: AuthUser,
    @Body({ schema: createUserSchema }) body: CreateUserInput,
  ) {
    return { data: await this.service.create(actor, body) };
  }

  @Patch(':id')
  @RequirePermissions('user:update')
  async update(
    @CurrentUser() actor: AuthUser,
    @Param('id', { schema: uuidSchema }) id: string,
    @Body({ schema: updateUserSchema }) body: UpdateUserInput,
  ) {
    return { data: await this.service.update(actor, id, body) };
  }

  @Post(':id/lock')
  @HttpCode(200)
  @RequirePermissions('user:lock')
  @ApiOperation({ summary: 'Khóa tài khoản (vô hiệu mọi phiên và token)' })
  async lock(
    @CurrentUser() actor: AuthUser,
    @Param('id', { schema: uuidSchema }) id: string,
    @Body({ schema: lockUserSchema }) body: LockUserInput,
  ) {
    return { data: await this.service.lock(actor, id, body.reason) };
  }

  @Post(':id/unlock')
  @HttpCode(200)
  @RequirePermissions('user:lock')
  async unlock(@CurrentUser() actor: AuthUser, @Param('id', { schema: uuidSchema }) id: string) {
    return { data: await this.service.unlock(actor, id) };
  }

  @Put(':id/roles')
  @RequirePermissions('user:assign_role')
  @ApiOperation({ summary: 'Thay toàn bộ vai trò (luật chống nâng quyền RBAC_DESIGN §4.1)' })
  async setRoles(
    @CurrentUser() actor: AuthUser,
    @Param('id', { schema: uuidSchema }) id: string,
    @Body({ schema: assignRolesSchema }) body: AssignRolesInput,
  ) {
    return { data: await this.service.setRoles(actor, id, body) };
  }

  @Delete(':id')
  @HttpCode(204)
  @RequirePermissions('user:delete')
  async remove(
    @CurrentUser() actor: AuthUser,
    @Param('id', { schema: uuidSchema }) id: string,
  ): Promise<void> {
    await this.service.remove(actor, id);
  }
}

@ApiTags('me')
@Controller('me/profile')
export class MeController {
  constructor(private readonly service: UsersService) {}

  @Get()
  @RequireAuth()
  async get(@CurrentUser() user: AuthUser) {
    return { data: await this.service.profile(user) };
  }

  @Patch()
  @RequirePermissions('profile:update_own')
  async update(
    @CurrentUser() user: AuthUser,
    @Body({ schema: updateProfileSchema }) body: UpdateProfileInput,
  ) {
    return { data: await this.service.updateProfile(user, body) };
  }
}
