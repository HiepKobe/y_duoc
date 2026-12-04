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
  adminProductListQuerySchema,
  createProductSchema,
  factTypeSchema,
  productCategoriesSchema,
  productDiseasesSchema,
  productFactSchema,
  productImagesSchema,
  productIngredientsSchema,
  productReferencesSchema,
  slugSchema,
  updateProductSchema,
  uuidSchema,
  type AdminProductListQuery,
  type CreateProductInput,
  type FactType,
  type ProductCategoriesInput,
  type ProductDiseasesInput,
  type ProductFactInput,
  type ProductImagesInput,
  type ProductIngredientsInput,
  type ProductReferencesInput,
  type UpdateProductInput,
} from '@yduoc/shared';
import { Public, RequirePermissions } from '../../common/decorators/auth.decorators.js';
import { ProductsService } from './products.service.js';

@ApiTags('public / products')
@Controller('products')
export class ProductsPublicController {
  constructor(private readonly service: ProductsService) {}

  @Get(':slug')
  @Public()
  @ApiOperation({ summary: 'Chi tiết sản phẩm (fact null ⇒ "Chưa có thông tin")' })
  async detail(@Param('slug', { schema: slugSchema }) slug: string) {
    return { data: await this.service.publicDetail(slug) };
  }

  @Get(':slug/related')
  @Public()
  @ApiOperation({ summary: 'Sản phẩm liên quan (cùng hoạt chất, rồi cùng danh mục), tối đa 8' })
  async related(@Param('slug', { schema: slugSchema }) slug: string) {
    return { data: await this.service.related(slug) };
  }
}

const id = () => Param('id', { schema: uuidSchema });

@ApiTags('admin / products')
@Controller('admin/products')
export class ProductsAdminController {
  constructor(private readonly service: ProductsService) {}

  @Get()
  @RequirePermissions('product:read')
  list(@Query({ schema: adminProductListQuerySchema }) query: AdminProductListQuery) {
    return this.service.adminList(query);
  }

  @Get(':id')
  @RequirePermissions('product:read')
  async get(@id() productId: string) {
    return { data: await this.service.adminDetail(productId) };
  }

  @Post()
  @RequirePermissions('product:create')
  @ApiOperation({ summary: 'Tạo sản phẩm (DRAFT)' })
  async create(@Body({ schema: createProductSchema }) body: CreateProductInput) {
    return { data: await this.service.create(body) };
  }

  @Patch(':id')
  @RequirePermissions('product:update')
  @ApiOperation({ summary: 'Sửa (PUBLISHED → 409 PUBLISHED_EDIT_REQUIRES_REVIEW cho tới GĐ3)' })
  async update(
    @id() productId: string,
    @Body({ schema: updateProductSchema }) body: UpdateProductInput,
  ) {
    return { data: await this.service.update(productId, body) };
  }

  @Put(':id/facts/:factType')
  @RequirePermissions('product:update')
  @ApiOperation({ summary: 'Đặt nội dung một nhóm thông tin (bắt buộc có nguồn)' })
  async setFact(
    @id() productId: string,
    @Param('factType', { schema: factTypeSchema }) factType: FactType,
    @Body({ schema: productFactSchema }) body: ProductFactInput,
  ) {
    return { data: await this.service.setFact(productId, factType, body) };
  }

  @Delete(':id/facts/:factType')
  @HttpCode(204)
  @RequirePermissions('product:update')
  async deleteFact(
    @id() productId: string,
    @Param('factType', { schema: factTypeSchema }) factType: FactType,
  ) {
    await this.service.deleteFact(productId, factType);
  }

  @Put(':id/ingredients')
  @RequirePermissions('product:update')
  async setIngredients(
    @id() productId: string,
    @Body({ schema: productIngredientsSchema }) body: ProductIngredientsInput,
  ) {
    return { data: await this.service.setIngredients(productId, body) };
  }

  @Put(':id/diseases')
  @RequirePermissions('product:update')
  async setDiseases(
    @id() productId: string,
    @Body({ schema: productDiseasesSchema }) body: ProductDiseasesInput,
  ) {
    return { data: await this.service.setDiseases(productId, body) };
  }

  @Put(':id/categories')
  @RequirePermissions('product:update')
  async setCategories(
    @id() productId: string,
    @Body({ schema: productCategoriesSchema }) body: ProductCategoriesInput,
  ) {
    return { data: await this.service.setCategories(productId, body) };
  }

  @Put(':id/images')
  @RequirePermissions('product:update')
  async setImages(
    @id() productId: string,
    @Body({ schema: productImagesSchema }) body: ProductImagesInput,
  ) {
    return { data: await this.service.setImages(productId, body) };
  }

  @Put(':id/references')
  @RequirePermissions('product:update')
  async setReferences(
    @id() productId: string,
    @Body({ schema: productReferencesSchema }) body: ProductReferencesInput,
  ) {
    return { data: await this.service.setReferences(productId, body) };
  }

  @Delete(':id')
  @HttpCode(204)
  @RequirePermissions('product:delete')
  async remove(@id() productId: string): Promise<void> {
    await this.service.remove(productId);
  }

  @Post(':id/restore')
  @HttpCode(200)
  @RequirePermissions('product:restore')
  async restore(@id() productId: string) {
    return { data: await this.service.restore(productId) };
  }

  @Post(':id/unpublish')
  @HttpCode(200)
  @RequirePermissions('product:publish')
  async unpublish(@id() productId: string) {
    return { data: await this.service.unpublish(productId) };
  }

  @Post(':id/republish')
  @HttpCode(200)
  @RequirePermissions('product:publish')
  async republish(@id() productId: string) {
    return { data: await this.service.republish(productId) };
  }
}
