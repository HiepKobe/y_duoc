import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  createLookupSchema,
  lookupKindSchema,
  updateLookupSchema,
  uuidSchema,
  type CreateLookupInput,
  type LookupKind,
  type UpdateLookupInput,
} from '@yduoc/shared';
import { Public, RequirePermissions } from '../../common/decorators/auth.decorators.js';
import { LookupsService } from './lookups.service.js';

@ApiTags('public / lookups')
@Controller('lookups')
export class LookupsPublicController {
  constructor(private readonly service: LookupsService) {}

  @Get()
  @Public()
  @ApiOperation({
    summary: 'Giá trị cho bộ lọc: dạng bào chế, đường dùng, quốc gia, loại sản phẩm…',
  })
  async get() {
    return { data: await this.service.publicLookups() };
  }
}

@ApiTags('admin / lookups')
@Controller('admin/lookups/:kind')
export class LookupsAdminController {
  constructor(private readonly service: LookupsService) {}

  @Get()
  @RequirePermissions('lookup:manage')
  async list(@Param('kind', { schema: lookupKindSchema }) kind: LookupKind) {
    return { data: await this.service.list(kind) };
  }

  @Post()
  @RequirePermissions('lookup:manage')
  async create(
    @Param('kind', { schema: lookupKindSchema }) kind: LookupKind,
    @Body({ schema: createLookupSchema }) body: CreateLookupInput,
  ) {
    return { data: await this.service.create(kind, body) };
  }

  @Patch(':id')
  @RequirePermissions('lookup:manage')
  async update(
    @Param('kind', { schema: lookupKindSchema }) kind: LookupKind,
    @Param('id', { schema: uuidSchema }) id: string,
    @Body({ schema: updateLookupSchema }) body: UpdateLookupInput,
  ) {
    return { data: await this.service.update(kind, id, body) };
  }

  @Delete(':id')
  @HttpCode(204)
  @RequirePermissions('lookup:manage')
  async remove(
    @Param('kind', { schema: lookupKindSchema }) kind: LookupKind,
    @Param('id', { schema: uuidSchema }) id: string,
  ): Promise<void> {
    await this.service.remove(kind, id);
  }
}
