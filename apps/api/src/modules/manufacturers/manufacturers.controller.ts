import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  adminRecordListQuerySchema,
  createManufacturerSchema,
  paginationQuerySchema,
  slugSchema,
  updateManufacturerSchema,
  uuidSchema,
  type AdminRecordListQuery,
  type CreateManufacturerInput,
  type PaginationQuery,
  type UpdateManufacturerInput,
} from '@yduoc/shared';
import { Public, RequirePermissions } from '../../common/decorators/auth.decorators.js';
import { ManufacturersService } from './manufacturers.service.js';

@ApiTags('public / manufacturers')
@Controller('manufacturers')
export class ManufacturersPublicController {
  constructor(private readonly service: ManufacturersService) {}

  @Get(':slug')
  @Public()
  @ApiOperation({ summary: 'Nhà sản xuất + sản phẩm (phân trang)' })
  async detail(
    @Param('slug', { schema: slugSchema }) slug: string,
    @Query({ schema: paginationQuerySchema }) query: PaginationQuery,
  ) {
    return { data: await this.service.publicDetail(slug, query) };
  }
}

@ApiTags('admin / manufacturers')
@Controller('admin/manufacturers')
export class ManufacturersAdminController {
  constructor(private readonly service: ManufacturersService) {}

  @Get()
  @RequirePermissions('manufacturer:read')
  list(@Query({ schema: adminRecordListQuerySchema }) query: AdminRecordListQuery) {
    return this.service.list(query);
  }

  @Get(':id')
  @RequirePermissions('manufacturer:read')
  async get(@Param('id', { schema: uuidSchema }) id: string) {
    return { data: await this.service.get(id) };
  }

  @Post()
  @RequirePermissions('manufacturer:manage')
  async create(@Body({ schema: createManufacturerSchema }) body: CreateManufacturerInput) {
    return { data: await this.service.create(body) };
  }

  @Patch(':id')
  @RequirePermissions('manufacturer:manage')
  async update(
    @Param('id', { schema: uuidSchema }) id: string,
    @Body({ schema: updateManufacturerSchema }) body: UpdateManufacturerInput,
  ) {
    return { data: await this.service.update(id, body) };
  }

  @Delete(':id')
  @HttpCode(204)
  @RequirePermissions('manufacturer:manage')
  async remove(@Param('id', { schema: uuidSchema }) id: string): Promise<void> {
    await this.service.remove(id);
  }
}
