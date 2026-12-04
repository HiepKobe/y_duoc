import { Controller, Delete, Get, HttpCode, Param, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { paginationQuerySchema, uuidSchema, type PaginationQuery } from '@yduoc/shared';
import type { AuthUser } from '../../common/context/request-context.js';
import { CurrentUser, RequirePermissions } from '../../common/decorators/auth.decorators.js';
import { Errors } from '../../common/errors/app-exception.js';
import { FavoritesService } from './favorites.service.js';

/** Yêu thích gắn với tài khoản: luôn cần người dùng đăng nhập (kể cả khi RBAC_ENFORCEMENT=off ở GĐ2). */
function requireUser(user: AuthUser | undefined): string {
  if (!user) throw Errors.unauthenticated();
  return user.id;
}

@ApiTags('me / favorites')
@Controller('me/favorites')
export class FavoritesController {
  constructor(private readonly service: FavoritesService) {}

  @Get()
  @RequirePermissions('favorite:manage_own')
  @ApiOperation({ summary: 'Sản phẩm yêu thích (phân trang)' })
  list(
    @CurrentUser() user: AuthUser | undefined,
    @Query({ schema: paginationQuerySchema }) query: PaginationQuery,
  ) {
    return this.service.list(requireUser(user), query);
  }

  @Get('ids')
  @RequirePermissions('favorite:manage_own')
  async ids(@CurrentUser() user: AuthUser | undefined) {
    return { data: await this.service.ids(requireUser(user)) };
  }

  @Put(':productId')
  @HttpCode(204)
  @RequirePermissions('favorite:manage_own')
  async add(
    @CurrentUser() user: AuthUser | undefined,
    @Param('productId', { schema: uuidSchema }) productId: string,
  ) {
    await this.service.add(requireUser(user), productId);
  }

  @Delete(':productId')
  @HttpCode(204)
  @RequirePermissions('favorite:manage_own')
  async remove(
    @CurrentUser() user: AuthUser | undefined,
    @Param('productId', { schema: uuidSchema }) productId: string,
  ) {
    await this.service.remove(requireUser(user), productId);
  }
}
