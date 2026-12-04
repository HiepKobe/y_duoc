import { Controller, Delete, Get, HttpCode, Param, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { paginationQuerySchema, uuidSchema, type PaginationQuery } from '@yduoc/shared';
import type { AuthUser } from '../../common/context/request-context.js';
import { CurrentUser, RequirePermissions } from '../../common/decorators/auth.decorators.js';
import { FavoritesService } from './favorites.service.js';

@ApiTags('me / favorites')
@Controller('me/favorites')
export class FavoritesController {
  constructor(private readonly service: FavoritesService) {}

  @Get()
  @RequirePermissions('favorite:manage_own')
  @ApiOperation({ summary: 'Sản phẩm yêu thích (phân trang)' })
  list(
    @CurrentUser() user: AuthUser,
    @Query({ schema: paginationQuerySchema }) query: PaginationQuery,
  ) {
    return this.service.list(user.id, query);
  }

  @Get('ids')
  @RequirePermissions('favorite:manage_own')
  async ids(@CurrentUser() user: AuthUser) {
    return { data: await this.service.ids(user.id) };
  }

  @Put(':productId')
  @HttpCode(204)
  @RequirePermissions('favorite:manage_own')
  async add(
    @CurrentUser() user: AuthUser,
    @Param('productId', { schema: uuidSchema }) productId: string,
  ) {
    await this.service.add(user.id, productId);
  }

  @Delete(':productId')
  @HttpCode(204)
  @RequirePermissions('favorite:manage_own')
  async remove(
    @CurrentUser() user: AuthUser,
    @Param('productId', { schema: uuidSchema }) productId: string,
  ) {
    await this.service.remove(user.id, productId);
  }
}
