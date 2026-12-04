import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import {
  adminContentListQuerySchema,
  createIngredientSchema,
  publicAlphaListQuerySchema,
  publicProductListQuerySchema,
  slugSchema,
  updateIngredientSchema,
  uuidSchema,
  type AdminContentListQuery,
  type CreateIngredientInput,
  type PublicAlphaListQuery,
  type PublicProductListQuery,
  type UpdateIngredientInput,
} from '@yduoc/shared';
import { Public, RequirePermissions } from '../../common/decorators/auth.decorators.js';
import { editResponse } from '../reviews/edit-response.js';
import { IngredientsService } from './ingredients.service.js';

@ApiTags('public / ingredients')
@Controller('ingredients')
export class IngredientsPublicController {
  constructor(private readonly service: IngredientsService) {}

  @Get()
  @Public()
  @ApiOperation({ summary: 'Danh sách hoạt chất (q, letter A–Z)' })
  list(@Query({ schema: publicAlphaListQuerySchema }) query: PublicAlphaListQuery) {
    return this.service.publicList(query);
  }

  @Get(':slug')
  @Public()
  async detail(@Param('slug', { schema: slugSchema }) slug: string) {
    return { data: await this.service.publicDetail(slug) };
  }

  @Get(':slug/products')
  @Public()
  @ApiOperation({ summary: 'Sản phẩm chứa hoạt chất' })
  products(
    @Param('slug', { schema: slugSchema }) slug: string,
    @Query({ schema: publicProductListQuerySchema }) query: PublicProductListQuery,
  ) {
    return this.service.publicProducts(slug, query);
  }
}

@ApiTags('admin / ingredients')
@Controller('admin/ingredients')
export class IngredientsAdminController {
  constructor(private readonly service: IngredientsService) {}

  @Get()
  @RequirePermissions('ingredient:read')
  list(@Query({ schema: adminContentListQuerySchema }) query: AdminContentListQuery) {
    return this.service.adminList(query);
  }

  @Get(':id')
  @RequirePermissions('ingredient:read')
  async get(@Param('id', { schema: uuidSchema }) id: string) {
    return { data: await this.service.adminDetail(id) };
  }

  @Post()
  @RequirePermissions('ingredient:create')
  async create(@Body({ schema: createIngredientSchema }) body: CreateIngredientInput) {
    return { data: await this.service.create(body) };
  }

  @Patch(':id')
  @RequirePermissions('ingredient:update')
  async update(
    @Param('id', { schema: uuidSchema }) id: string,
    @Body({ schema: updateIngredientSchema }) body: UpdateIngredientInput,
    @Res({ passthrough: true }) res: Response,
  ) {
    return editResponse(res, await this.service.update(id, body));
  }

  @Delete(':id')
  @HttpCode(204)
  @RequirePermissions('ingredient:delete')
  async remove(@Param('id', { schema: uuidSchema }) id: string): Promise<void> {
    await this.service.remove(id);
  }

  @Post(':id/submit')
  @HttpCode(200)
  @RequirePermissions('ingredient:submit')
  @ApiOperation({ summary: 'Gửi duyệt (DRAFT/REJECTED → PENDING_REVIEW)' })
  async submit(@Param('id', { schema: uuidSchema }) id: string) {
    return { data: await this.service.submit(id) };
  }

  @Post(':id/withdraw')
  @HttpCode(200)
  @RequirePermissions('ingredient:submit')
  @ApiOperation({ summary: 'Người gửi rút lại yêu cầu duyệt' })
  async withdraw(@Param('id', { schema: uuidSchema }) id: string) {
    return { data: await this.service.withdraw(id) };
  }

  @Post(':id/restore')
  @HttpCode(200)
  @RequirePermissions('ingredient:delete')
  async restore(@Param('id', { schema: uuidSchema }) id: string) {
    return { data: await this.service.restore(id) };
  }

  @Post(':id/unpublish')
  @HttpCode(200)
  @RequirePermissions('ingredient:publish')
  async unpublish(@Param('id', { schema: uuidSchema }) id: string) {
    return { data: await this.service.unpublish(id) };
  }

  @Post(':id/republish')
  @HttpCode(200)
  @RequirePermissions('ingredient:publish')
  async republish(@Param('id', { schema: uuidSchema }) id: string) {
    return { data: await this.service.republish(id) };
  }
}
