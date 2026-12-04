import { Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import {
  SAMPLE_PREFIX,
  type AdminRecordListQuery,
  type CreateManufacturerInput,
  type PaginationQuery,
  type UpdateManufacturerInput,
} from '@yduoc/shared';
import { AuditService, diffFields } from '../../audit/audit.service.js';
import {
  loadProvenanceLookups,
  pickProvenancePatch,
  provenanceFromInput,
  toProvenance,
} from '../../common/content/provenance.js';
import { PublicConfig } from '../../common/content/public-config.js';
import { SlugRedirectService } from '../../common/content/slug-redirect.service.js';
import { Errors } from '../../common/errors/app-exception.js';
import { toPage } from '../../common/http/pagination.js';
import { assertSlugAvailable, uniqueSlug } from '../../common/utils/slug.js';
import { InjectDb, type Db } from '../../database/database.module.js';
import { products } from '../../database/schema/index.js';
import { ProductCardsRepository } from '../products/product-cards.repository.js';
import { ProductSearchIndexer } from '../products/product-search.indexer.js';
import { ManufacturersRepository } from './manufacturers.repository.js';

const RESOURCE = 'manufacturer';

@Injectable()
export class ManufacturersService {
  constructor(
    @InjectDb() private readonly db: Db,
    private readonly repo: ManufacturersRepository,
    private readonly audit: AuditService,
    private readonly cards: ProductCardsRepository,
    private readonly indexer: ProductSearchIndexer,
    private readonly redirects: SlugRedirectService,
    private readonly publicConfig: PublicConfig,
  ) {}

  async list(query: AdminRecordListQuery) {
    const { rows, total } = await this.repo.list(query);
    return toPage(rows, total, query.page, query.pageSize);
  }

  async get(id: string) {
    const row = await this.repo.findById(id);
    if (!row) throw Errors.notFound('Nhà sản xuất');
    return row;
  }

  async create(input: CreateManufacturerInput) {
    const slug = await this.resolveSlug(input.slug, input.name);
    return this.db.transaction(async (tx) => {
      const row = await this.repo.insert(tx, {
        name: input.name,
        slug,
        countryCode: input.countryCode ?? null,
        address: input.address ?? null,
        website: input.website ?? null,
        description: input.description ?? null,
        status: input.status ?? 'ACTIVE',
        isSample: input.isSample ?? false,
        ...provenanceFromInput(input),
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

  async update(id: string, input: UpdateManufacturerInput) {
    const current = await this.get(id);
    const name = input.name ?? current.name;
    if ((input.isSample ?? current.isSample) !== name.startsWith(SAMPLE_PREFIX)) {
      throw Errors.validation([
        {
          field: 'name',
          code: 'sample_prefix',
          message: 'Dữ liệu mẫu phải (và chỉ dữ liệu mẫu mới) có tiền tố [MẪU]',
        },
      ]);
    }
    if (input.slug && input.slug !== current.slug) {
      await assertSlugAvailable(input.slug, (s) => this.repo.slugExists(s, id));
    }
    const provenance = pickProvenancePatch(input);
    const touchesInfo =
      Object.keys(provenance).length > 0 ||
      input.countryCode !== undefined ||
      input.name !== undefined;
    return this.db.transaction(async (tx) => {
      const row = await this.repo.update(tx, id, {
        ...input,
        ...provenance,
        // Thông tin nhà sản xuất thay đổi → cần xác minh lại.
        ...(touchesInfo
          ? { verificationStatus: 'PENDING' as const, verifiedBy: null, verifiedAt: null }
          : {}),
      });
      if (row.slug !== current.slug)
        await this.redirects.recordChange(tx, 'MANUFACTURER', id, current.slug, row.slug);
      if (row.name !== current.name) {
        await this.indexer.refreshMany(tx, await this.repo.productIds(id, tx));
      }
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
    const used = await this.repo.productCount(id);
    if (used > 0)
      throw Errors.referenceConflict(
        `Nhà sản xuất đang có ${used} sản phẩm; hãy chuyển sản phẩm trước`,
      );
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

  /** GET /manufacturers/{slug} – thông tin + sản phẩm đã xuất bản. */
  async publicDetail(slug: string, query: PaginationQuery) {
    const found = await this.repo.findPublicBySlug(slug, this.publicConfig.hideSample);
    if (!found) {
      const movedId = await this.redirects.findEntityId('MANUFACTURER', slug);
      const moved = movedId ? await this.repo.findById(movedId) : undefined;
      if (moved && moved.status === 'ACTIVE') return { redirectTo: `/nha-san-xuat/${moved.slug}` };
      throw Errors.notFound('Nhà sản xuất');
    }
    const m = found.manufacturer;
    const [lookups, productPage] = await Promise.all([
      loadProvenanceLookups(this.db, [m]),
      this.cards.page(eq(products.manufacturerId, m.id), 'name', query.page, query.pageSize),
    ]);
    return {
      id: m.id,
      slug: m.slug,
      name: m.name,
      isSample: m.isSample,
      country: m.countryCode ? { code: m.countryCode, name: found.countryName } : null,
      address: m.address,
      website: m.website,
      description: m.description,
      provenance: toProvenance(m, lookups),
      updatedAt: m.updatedAt,
      products: productPage,
    };
  }

  private async resolveSlug(slug: string | undefined, name: string): Promise<string> {
    const exists = (s: string) => this.repo.slugExists(s);
    if (slug) {
      await assertSlugAvailable(slug, exists);
      return slug;
    }
    return uniqueSlug(name, exists, 220);
  }
}
