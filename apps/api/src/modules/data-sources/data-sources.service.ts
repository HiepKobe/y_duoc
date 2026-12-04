import { Injectable } from '@nestjs/common';
import type {
  AdminRecordListQuery,
  CreateDataSourceInput,
  UpdateDataSourceInput,
} from '@yduoc/shared';
import { AuditService, diffFields } from '../../audit/audit.service.js';
import { Errors } from '../../common/errors/app-exception.js';
import { toPage } from '../../common/http/pagination.js';
import { InjectDb, type Db } from '../../database/database.module.js';
import { DataSourcesRepository } from './data-sources.repository.js';

const RESOURCE = 'data_source';

@Injectable()
export class DataSourcesService {
  constructor(
    @InjectDb() private readonly db: Db,
    private readonly repo: DataSourcesRepository,
    private readonly audit: AuditService,
  ) {}

  async list(query: AdminRecordListQuery) {
    const { rows, total } = await this.repo.list(query);
    return toPage(rows, total, query.page, query.pageSize);
  }

  async get(id: string) {
    const row = await this.repo.findById(id);
    if (!row) throw Errors.notFound('Nguồn dữ liệu');
    return row;
  }

  async create(input: CreateDataSourceInput) {
    if (await this.repo.nameExists(input.name))
      throw Errors.conflict('Tên nguồn dữ liệu đã tồn tại');
    return this.db.transaction(async (tx) => {
      const row = await this.repo.insert(tx, {
        name: input.name,
        organization: input.organization ?? null,
        url: input.url ?? null,
        sourceType: input.sourceType,
        description: input.description ?? null,
        legalNote: input.legalNote ?? null,
        lastUpdatedAt: input.lastUpdatedAt ?? null,
        status: input.status ?? 'ACTIVE',
        isSample: input.isSample ?? false,
      });
      await this.audit.record(tx, {
        action: 'CREATE',
        resourceType: RESOURCE,
        resourceId: row.id,
        after: row,
      });
      return row;
    });
  }

  async update(id: string, input: UpdateDataSourceInput) {
    const current = await this.get(id);
    const name = input.name ?? current.name;
    const isSample = input.isSample ?? current.isSample;
    if (isSample !== name.startsWith('[MẪU]')) {
      throw Errors.validation([
        {
          field: 'name',
          code: 'sample_prefix',
          message: 'Dữ liệu mẫu phải (và chỉ dữ liệu mẫu mới) có tiền tố [MẪU]',
        },
      ]);
    }
    if (input.name && input.name !== current.name && (await this.repo.nameExists(input.name, id))) {
      throw Errors.conflict('Tên nguồn dữ liệu đã tồn tại');
    }
    return this.db.transaction(async (tx) => {
      const row = await this.repo.update(tx, id, input);
      await this.audit.record(tx, {
        action: 'UPDATE',
        resourceType: RESOURCE,
        resourceId: id,
        ...diffFields(current, row),
      });
      return row;
    });
  }

  async remove(id: string): Promise<void> {
    const current = await this.get(id);
    const used = await this.repo.usageCount(id);
    if (used > 0) {
      throw Errors.referenceConflict(
        `Nguồn đang được trích dẫn bởi ${used} thông tin; chuyển sang INACTIVE thay vì xóa để giữ lịch sử nguồn`,
      );
    }
    await this.db.transaction(async (tx) => {
      await this.repo.update(tx, id, { deletedAt: new Date() });
      await this.audit.record(tx, {
        action: 'DELETE',
        resourceType: RESOURCE,
        resourceId: id,
        before: current,
      });
    });
  }
}
