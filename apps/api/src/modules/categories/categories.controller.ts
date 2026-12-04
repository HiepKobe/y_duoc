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
  createCategorySchema,
  publicProductListQuerySchema,
  reorderCategoriesSchema,
  slugSchema,
  updateCategorySchema,
  uuidSchema,
  type CreateCategoryInput,
  type PublicProductListQuery,
  type ReorderCategoriesInput,
  type UpdateCategoryInput,
} from '@yduoc/shared';
import { Public, RequirePermissions } from '../../common/decorators/auth.decorators.js';
import { CategoriesService } from './categories.service.js';

@ApiTags('public / categories')
@Controller('categories')
export class CategoriesPublicController {
  constructor(private readonly service: CategoriesService) {}

  @Get('tree')
  @Public()
  @ApiOperation({ summary: 'Cây danh mục (kèm productCount của cả nhánh)' })
  async tree() {
    return { data: await this.service.publicTree() };
  }

  @Get(':slug')
  @Public()
  @ApiOperation({ summary: 'Chi tiết danh mục + breadcrumb + danh mục con' })
  async detail(@Param('slug', { schema: slugSchema }) slug: string) {
    return { data: await this.service.publicDetail(slug) };
  }

  @Get(':slug/products')
  @Public()
  @ApiOperation({ summary: 'Sản phẩm thuộc danh mục và danh mục con' })
  products(
    @Param('slug', { schema: slugSchema }) slug: string,
    @Query({ schema: publicProductListQuerySchema }) query: PublicProductListQuery,
  ) {
    return this.service.publicProducts(slug, query);
  }
}

@ApiTags('admin / categories')
@Controller('admin/categories')
export class CategoriesAdminController {
  constructor(private readonly service: CategoriesService) {}

  @Get('tree')
  @RequirePermissions('category:read')
  async tree() {
    return { data: await this.service.adminTree() };
  }

  @Put('reorder')
  @RequirePermissions('category:manage')
  @ApiOperation({ summary: 'Đổi cha và thứ tự nhiều danh mục' })
  async reorder(@Body({ schema: reorderCategoriesSchema }) body: ReorderCategoriesInput) {
    return { data: await this.service.reorder(body) };
  }

  @Get(':id')
  @RequirePermissions('category:read')
  async get(@Param('id', { schema: uuidSchema }) id: string) {
    return { data: await this.service.get(id) };
  }

  @Post()
  @RequirePermissions('category:manage')
  async create(@Body({ schema: createCategorySchema }) body: CreateCategoryInput) {
    return { data: await this.service.create(body) };
  }

  @Patch(':id')
  @RequirePermissions('category:manage')
  async update(
    @Param('id', { schema: uuidSchema }) id: string,
    @Body({ schema: updateCategorySchema }) body: UpdateCategoryInput,
  ) {
    return { data: await this.service.update(id, body) };
  }

  @Delete(':id')
  @HttpCode(204)
  @RequirePermissions('category:manage')
  async remove(@Param('id', { schema: uuidSchema }) id: string): Promise<void> {
    await this.service.remove(id);
  }
}
