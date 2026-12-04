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
  createDiseaseSchema,
  publicAlphaListQuerySchema,
  publicProductListQuerySchema,
  slugSchema,
  updateDiseaseSchema,
  uuidSchema,
  type AdminContentListQuery,
  type CreateDiseaseInput,
  type PublicAlphaListQuery,
  type PublicProductListQuery,
  type UpdateDiseaseInput,
} from '@yduoc/shared';
import { Public, RequirePermissions } from '../../common/decorators/auth.decorators.js';
import { editResponse } from '../reviews/edit-response.js';
import { DiseasesService } from './diseases.service.js';

@ApiTags('public / diseases')
@Controller('diseases')
export class DiseasesPublicController {
  constructor(private readonly service: DiseasesService) {}

  @Get()
  @Public()
  @ApiOperation({ summary: 'Danh sách bệnh lý (q, letter A–Z)' })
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
  @ApiOperation({ summary: 'Sản phẩm liên quan theo nguồn công bố (kèm relationType)' })
  products(
    @Param('slug', { schema: slugSchema }) slug: string,
    @Query({ schema: publicProductListQuerySchema }) query: PublicProductListQuery,
  ) {
    return this.service.publicProducts(slug, query);
  }
}

@ApiTags('admin / diseases')
@Controller('admin/diseases')
export class DiseasesAdminController {
  constructor(private readonly service: DiseasesService) {}

  @Get()
  @RequirePermissions('disease:read')
  list(@Query({ schema: adminContentListQuerySchema }) query: AdminContentListQuery) {
    return this.service.adminList(query);
  }

  @Get(':id')
  @RequirePermissions('disease:read')
  async get(@Param('id', { schema: uuidSchema }) id: string) {
    return { data: await this.service.adminDetail(id) };
  }

  @Post()
  @RequirePermissions('disease:create')
  async create(@Body({ schema: createDiseaseSchema }) body: CreateDiseaseInput) {
    return { data: await this.service.create(body) };
  }

  @Patch(':id')
  @RequirePermissions('disease:update')
  async update(
    @Param('id', { schema: uuidSchema }) id: string,
    @Body({ schema: updateDiseaseSchema }) body: UpdateDiseaseInput,
    @Res({ passthrough: true }) res: Response,
  ) {
    return editResponse(res, await this.service.update(id, body));
  }

  @Delete(':id')
  @HttpCode(204)
  @RequirePermissions('disease:delete')
  async remove(@Param('id', { schema: uuidSchema }) id: string): Promise<void> {
    await this.service.remove(id);
  }

  @Post(':id/submit')
  @HttpCode(200)
  @RequirePermissions('disease:submit')
  @ApiOperation({ summary: 'Gửi duyệt (DRAFT/REJECTED → PENDING_REVIEW)' })
  async submit(@Param('id', { schema: uuidSchema }) id: string) {
    return { data: await this.service.submit(id) };
  }

  @Post(':id/withdraw')
  @HttpCode(200)
  @RequirePermissions('disease:submit')
  @ApiOperation({ summary: 'Người gửi rút lại yêu cầu duyệt' })
  async withdraw(@Param('id', { schema: uuidSchema }) id: string) {
    return { data: await this.service.withdraw(id) };
  }

  @Post(':id/restore')
  @HttpCode(200)
  @RequirePermissions('disease:delete')
  async restore(@Param('id', { schema: uuidSchema }) id: string) {
    return { data: await this.service.restore(id) };
  }

  @Post(':id/unpublish')
  @HttpCode(200)
  @RequirePermissions('disease:publish')
  async unpublish(@Param('id', { schema: uuidSchema }) id: string) {
    return { data: await this.service.unpublish(id) };
  }

  @Post(':id/republish')
  @HttpCode(200)
  @RequirePermissions('disease:publish')
  async republish(@Param('id', { schema: uuidSchema }) id: string) {
    return { data: await this.service.republish(id) };
  }
}
