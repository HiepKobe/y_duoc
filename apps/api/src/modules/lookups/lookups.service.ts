import { Injectable } from '@nestjs/common';
import {
  LABELS,
  PRESCRIPTION_TYPES,
  PRODUCT_TYPES,
  REGISTRATION_STATUSES,
  type CreateLookupInput,
  type LookupKind,
  type UpdateLookupInput,
} from '@yduoc/shared';
import { Errors } from '../../common/errors/app-exception.js';
import { assertSlugAvailable, uniqueSlug } from '../../common/utils/slug.js';
import { AuditService, diffFields } from '../../audit/audit.service.js';
import { InjectDb, type Db } from '../../database/database.module.js';
import { LookupsRepository } from './lookups.repository.js';

const RESOURCE: Record<LookupKind, string> = {
  'dosage-forms': 'dosage_form',
  routes: 'administration_route',
};

@Injectable()
export class LookupsService {
  constructor(
    @InjectDb() private readonly db: Db,
    private readonly repo: LookupsRepository,
    private readonly audit: AuditService,
  ) {}

  /** Dữ liệu cho bộ lọc public (API_DOCUMENTATION §6 – GET /lookups). */
  async publicLookups() {
    const [dosageForms, routes, countries] = await Promise.all([
      this.repo.listActive('dosage-forms'),
      this.repo.listActive('routes'),
      this.repo.listCountries(),
    ]);
    const options = <T extends string>(values: readonly T[], labels: Record<T, string>) =>
      values.map((value) => ({ value, label: labels[value] }));
    return {
      dosageForms,
      routes,
      countries: countries.map((c) => ({ code: c.code, name: c.nameVi })),
      productTypes: options(PRODUCT_TYPES, LABELS.productType),
      prescriptionTypes: options(PRESCRIPTION_TYPES, LABELS.prescriptionType),
      registrationStatuses: options(REGISTRATION_STATUSES, LABELS.registrationStatus),
    };
  }

  list(kind: LookupKind) {
    return this.repo.listAll(kind);
  }

  async create(kind: LookupKind, input: CreateLookupInput) {
    const exists = (s: string) => this.repo.slugExists(kind, s);
    let slug: string;
    if (input.slug) {
      await assertSlugAvailable(input.slug, exists);
      slug = input.slug;
    } else {
      slug = await uniqueSlug(input.name, exists, 120);
    }
    return this.db.transaction(async (tx) => {
      const row = await this.repo.insert(tx, kind, {
        name: input.name,
        slug,
        sortOrder: input.sortOrder ?? 0,
        status: input.status ?? 'ACTIVE',
      });
      await this.audit.record(tx, {
        action: 'CREATE',
        resourceType: RESOURCE[kind],
        resourceId: row.id,
        after: row,
      });
      return row;
    });
  }

  async update(kind: LookupKind, id: string, input: UpdateLookupInput) {
    const current = await this.repo.findById(kind, id);
    if (!current) throw Errors.notFound('Giá trị danh mục');
    if (input.slug && input.slug !== current.slug) {
      await assertSlugAvailable(input.slug, (s) => this.repo.slugExists(kind, s, id));
    }
    return this.db.transaction(async (tx) => {
      const row = await this.repo.update(tx, kind, id, {
        ...(input.name !== undefined && { name: input.name }),
        ...(input.slug !== undefined && { slug: input.slug }),
        ...(input.sortOrder !== undefined && { sortOrder: input.sortOrder }),
        ...(input.status !== undefined && { status: input.status }),
      });
      await this.audit.record(tx, {
        action: 'UPDATE',
        resourceType: RESOURCE[kind],
        resourceId: id,
        ...diffFields(current, row),
      });
      return row;
    });
  }

  async remove(kind: LookupKind, id: string): Promise<void> {
    const current = await this.repo.findById(kind, id);
    if (!current) throw Errors.notFound('Giá trị danh mục');
    const used = await this.repo.usageCount(kind, id);
    if (used > 0) {
      throw Errors.referenceConflict(
        `Đang được dùng bởi ${used} sản phẩm; hãy chuyển sang trạng thái INACTIVE`,
      );
    }
    await this.db.transaction(async (tx) => {
      await this.repo.update(tx, kind, id, { deletedAt: new Date() });
      await this.audit.record(tx, {
        action: 'DELETE',
        resourceType: RESOURCE[kind],
        resourceId: id,
        before: current,
      });
    });
  }
}
