import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import {
  adminRecordListQuerySchema,
  createDataSourceSchema,
  updateDataSourceSchema,
  uuidSchema,
  type AdminRecordListQuery,
  type CreateDataSourceInput,
  type UpdateDataSourceInput,
} from '@yduoc/shared';
import { RequirePermissions } from '../../common/decorators/auth.decorators.js';
import { DataSourcesService } from './data-sources.service.js';

@ApiTags('admin / data-sources')
@Controller('admin/data-sources')
export class DataSourcesController {
  constructor(private readonly service: DataSourcesService) {}

  @Get()
  @RequirePermissions('data_source:read')
  list(@Query({ schema: adminRecordListQuerySchema }) query: AdminRecordListQuery) {
    return this.service.list(query);
  }

  @Get(':id')
  @RequirePermissions('data_source:read')
  async get(@Param('id', { schema: uuidSchema }) id: string) {
    return { data: await this.service.get(id) };
  }

  @Post()
  @RequirePermissions('data_source:manage')
  async create(@Body({ schema: createDataSourceSchema }) body: CreateDataSourceInput) {
    return { data: await this.service.create(body) };
  }

  @Patch(':id')
  @RequirePermissions('data_source:manage')
  async update(
    @Param('id', { schema: uuidSchema }) id: string,
    @Body({ schema: updateDataSourceSchema }) body: UpdateDataSourceInput,
  ) {
    return { data: await this.service.update(id, body) };
  }

  @Delete(':id')
  @HttpCode(204)
  @RequirePermissions('data_source:manage')
  async remove(@Param('id', { schema: uuidSchema }) id: string): Promise<void> {
    await this.service.remove(id);
  }
}
