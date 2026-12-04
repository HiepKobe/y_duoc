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
  Res,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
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
import { editResponse } from '../reviews/edit-response.js';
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
  @ApiOperation({ summary: 'Sửa; nội dung đã xuất bản → bản sửa chờ duyệt (202)' })
  async update(
    @id() productId: string,
    @Body({ schema: updateProductSchema }) body: UpdateProductInput,
    @Res({ passthrough: true }) res: Response,
  ) {
    return editResponse(res, await this.service.update(productId, body));
  }

  @Put(':id/facts/:factType')
  @RequirePermissions('product:update')
  @ApiOperation({ summary: 'Đặt nội dung một nhóm thông tin (bắt buộc có nguồn)' })
  async setFact(
    @id() productId: string,
    @Param('factType', { schema: factTypeSchema }) factType: FactType,
    @Body({ schema: productFactSchema }) body: ProductFactInput,
    @Res({ passthrough: true }) res: Response,
  ) {
    return editResponse(res, await this.service.setFact(productId, factType, body));
  }

  @Delete(':id/facts/:factType')
  @RequirePermissions('product:update')
  @ApiOperation({ summary: 'Xóa một nhóm thông tin (204; nội dung đã xuất bản → 202 chờ duyệt)' })
  async deleteFact(
    @id() productId: string,
    @Param('factType', { schema: factTypeSchema }) factType: FactType,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.service.deleteFact(productId, factType);
    if (result.kind === 'applied') {
      res.status(204);
      return;
    }
    return editResponse(res, result);
  }

  @Put(':id/ingredients')
  @RequirePermissions('product:update')
  async setIngredients(
    @id() productId: string,
    @Body({ schema: productIngredientsSchema }) body: ProductIngredientsInput,
    @Res({ passthrough: true }) res: Response,
  ) {
    return editResponse(res, await this.service.setIngredients(productId, body));
  }

  @Put(':id/diseases')
  @RequirePermissions('product:update')
  async setDiseases(
    @id() productId: string,
    @Body({ schema: productDiseasesSchema }) body: ProductDiseasesInput,
    @Res({ passthrough: true }) res: Response,
  ) {
    return editResponse(res, await this.service.setDiseases(productId, body));
  }

  @Put(':id/categories')
  @RequirePermissions('product:update')
  async setCategories(
    @id() productId: string,
    @Body({ schema: productCategoriesSchema }) body: ProductCategoriesInput,
    @Res({ passthrough: true }) res: Response,
  ) {
    return editResponse(res, await this.service.setCategories(productId, body));
  }

  @Put(':id/images')
  @RequirePermissions('product:update')
  async setImages(
    @id() productId: string,
    @Body({ schema: productImagesSchema }) body: ProductImagesInput,
    @Res({ passthrough: true }) res: Response,
  ) {
    return editResponse(res, await this.service.setImages(productId, body));
  }

  @Put(':id/references')
  @RequirePermissions('product:update')
  async setReferences(
    @id() productId: string,
    @Body({ schema: productReferencesSchema }) body: ProductReferencesInput,
    @Res({ passthrough: true }) res: Response,
  ) {
    return editResponse(res, await this.service.setReferences(productId, body));
  }

  @Delete(':id')
  @HttpCode(204)
  @RequirePermissions('product:delete')
  async remove(@id() productId: string): Promise<void> {
    await this.service.remove(productId);
  }

  @Post(':id/submit')
  @HttpCode(200)
  @RequirePermissions('product:submit')
  @ApiOperation({ summary: 'Gửi duyệt (DRAFT/REJECTED → PENDING_REVIEW)' })
  async submit(@id() productId: string) {
    return { data: await this.service.submit(productId) };
  }

  @Post(':id/withdraw')
  @HttpCode(200)
  @RequirePermissions('product:submit')
  @ApiOperation({ summary: 'Người gửi rút lại yêu cầu duyệt' })
  async withdraw(@id() productId: string) {
    return { data: await this.service.withdraw(productId) };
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
