import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { auditLogQuerySchema, type AuditLogQuery } from '@yduoc/shared';
import { RequirePermissions } from '../common/decorators/auth.decorators.js';
import { AuditService } from './audit.service.js';

@ApiTags('admin / audit')
@Controller('admin/audit-logs')
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  @Get()
  @RequirePermissions('audit:read')
  @ApiOperation({ summary: 'Tra cứu audit log' })
  list(@Query({ schema: auditLogQuerySchema }) query: AuditLogQuery) {
    return this.audit.list(query);
  }
}
