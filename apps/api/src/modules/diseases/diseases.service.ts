import { Injectable, type OnModuleInit } from '@nestjs/common';
import { and, eq, inArray, sql } from 'drizzle-orm';
import {
  SAMPLE_PREFIX,
  type AdminContentListQuery,
  type CreateDiseaseInput,
  type PublicAlphaListQuery,
  type PublicProductListQuery,
  type UpdateDiseaseInput,
} from '@yduoc/shared';
import { AuditService, diffFields } from '../../audit/audit.service.js';
import { assertCanRepublish, assertCanUnpublish } from '../../common/content/content-status.js';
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
import { sanitizeRichText } from '../../common/utils/html.js';
import { assertSlugAvailable, uniqueSlug } from '../../common/utils/slug.js';
import { lockRow } from '../../common/db/query.js';
import { InjectDb, type Db, type Tx } from '../../database/database.module.js';
import { diseases, productDiseases, products } from '../../database/schema/index.js';
import { ProductCardsRepository } from '../products/product-cards.repository.js';
import { ContentWorkflowService, type EditResult } from '../reviews/content-workflow.service.js';
import type { RevisionOp, WorkflowAdapter } from '../reviews/workflow.types.js';
import { DiseasesRepository, type DiseaseRow } from './diseases.repository.js';

const RESOURCE = 'disease';
const ENTITY = 'DISEASE';

@Injectable()
export class DiseasesService implements OnModuleInit {
  constructor(
    @InjectDb() private readonly db: Db,
    private readonly repo: DiseasesRepository,
    private readonly audit: AuditService,
    private readonly cards: ProductCardsRepository,
    private readonly redirects: SlugRedirectService,
    private readonly publicConfig: PublicConfig,
    private readonly workflow: ContentWorkflowService,
  ) {}

  onModuleInit(): void {
    this.workflow.register(this.workflowAdapter());
  }

  /* ---------------- Admin ---------------- */

  async adminList(query: AdminContentListQuery) {
    const { rows, total } = await this.repo.adminList(query);
    return toPage(rows, total, query.page, query.pageSize);
  }

  async get(id: string, includeDeleted = false): Promise<DiseaseRow> {
    const row = await this.repo.findById(id, { includeDeleted });
    if (!row) throw Errors.notFound('Bệnh lý');
    return row;
  }

  async create(input: CreateDiseaseInput) {
    const slug = await this.resolveSlug(input.slug, input.name);
    return this.db.transaction(async (tx) => {
      const row = await this.repo.insert(tx, {
        name: input.name,
        otherNames: input.otherNames ?? [],
        slug,
        icd10Code: input.icd10Code ?? null,
        summary: input.summary ?? null,
        contentHtml: input.contentHtml ? sanitizeRichText(input.contentHtml) : null,
        status: 'DRAFT',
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

  async update(id: string, input: UpdateDiseaseInput): Promise<EditResult<DiseaseRow>> {
    const current = await this.get(id);
    const mode = await this.workflow.editMode(ENTITY, id, current.status);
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
    if (mode === 'revision') {
      return this.workflow.proposeEdit(ENTITY, id, { kind: 'update', payload: input });
    }
    const row = await this.db.transaction(async (tx) => {
      const updated = await this.writeUpdate(
        tx,
        current,
        input,
        ContentWorkflowService.statusAfterDirectEdit(current.status),
      );
      await this.audit.record(tx, {
        action: 'UPDATE',
        resourceType: RESOURCE,
        resourceId: id,
        ...diffFields(current, updated),
      });
      return updated;
    });
    return { kind: 'applied', data: row };
  }

  /** Ghi thay đổi (dùng chung cho sửa trực tiếp và áp dụng revision khi duyệt). */
  private async writeUpdate(
    tx: Tx,
    current: DiseaseRow,
    input: UpdateDiseaseInput,
    status?: DiseaseRow['status'],
  ): Promise<DiseaseRow> {
    const row = await this.repo.update(tx, current.id, {
      ...(input.name !== undefined && { name: input.name }),
      ...(input.otherNames !== undefined && { otherNames: input.otherNames }),
      ...(input.slug !== undefined && { slug: input.slug }),
      ...(input.icd10Code !== undefined && { icd10Code: input.icd10Code }),
      ...(input.summary !== undefined && { summary: input.summary }),
      ...(input.contentHtml !== undefined && {
        contentHtml: input.contentHtml ? sanitizeRichText(input.contentHtml) : null,
      }),
      ...(input.isSample !== undefined && { isSample: input.isSample }),
      ...pickProvenancePatch(input),
      ...(status && { status }),
      verificationStatus: 'PENDING',
      verifiedBy: null,
      verifiedAt: null,
    });
    if (row.slug !== current.slug && current.publishedAt) {
      await this.redirects.recordChange(tx, 'DISEASE', current.id, current.slug, row.slug);
    }
    return row;
  }

  submit(id: string) {
    return this.workflow.submit(ENTITY, id);
  }

  withdraw(id: string) {
    return this.workflow.withdraw(ENTITY, id);
  }

  async adminDetail(id: string) {
    const row = await this.get(id);
    return { ...row, pendingRevision: await this.workflow.pendingOf(ENTITY, id) };
  }

  private workflowAdapter(): WorkflowAdapter {
    const load = async (tx: Tx, id: string) => {
      await lockRow(tx, diseases, id);
      return this.repo.findById(id, { includeDeleted: true }, tx);
    };
    return {
      entityType: ENTITY,
      resource: RESOURCE,
      label: 'Bệnh lý',
      lockState: async (tx, id) => {
        const row = await load(tx, id);
        return (
          row && {
            id: row.id,
            status: row.status,
            publishedAt: row.publishedAt,
            deletedAt: row.deletedAt,
            title: row.name,
            hasSource: !!(row.dataSourceId || row.sourceUrl),
          }
        );
      },
      snapshot: async (tx, id) => ({ ...(await load(tx, id)) }),
      validateForSubmit: () => Promise.resolve([]),
      applyOp: async (tx, id, op: RevisionOp) => {
        if (op.kind !== 'update') throw new Error(`Thao tác không hỗ trợ: ${op.kind}`);
        const current = await load(tx, id);
        if (!current) throw Errors.notFound('Bệnh lý');
        await this.writeUpdate(tx, current, op.payload as UpdateDiseaseInput);
      },
      setStatus: async (tx, id, status) => {
        await this.repo.update(tx, id, { status });
      },
      publish: async (tx, id, p) => {
        await this.repo.update(tx, id, {
          status: p.status,
          publishedAt: p.publishedAt,
          verificationStatus: p.verificationStatus,
          verifiedBy: p.verifiedBy,
          verifiedAt: p.verifiedAt,
        });
      },
    };
  }

  async remove(id: string): Promise<void> {
    const current = await this.get(id);
    const used = await this.repo.productUsage(id);
    if (used > 0) throw Errors.referenceConflict(`Bệnh lý đang liên kết với ${used} sản phẩm`);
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

  async restore(id: string) {
    const current = await this.get(id, true);
    if (!current.deletedAt) throw Errors.invalidTransition('Bệnh lý chưa bị xóa');
    if (await this.repo.slugExists(current.slug, id)) {
      throw Errors.conflict('Slug đã được bản ghi khác sử dụng; đổi slug trước khi khôi phục');
    }
    return this.db.transaction(async (tx) => {
      const row = await this.repo.update(tx, id, { deletedAt: null });
      await this.audit.record(tx, { action: 'RESTORE', resourceType: RESOURCE, resourceId: id });
      return row;
    });
  }

  async unpublish(id: string) {
    const current = await this.get(id);
    assertCanUnpublish(current.status);
    return this.setStatus(current, 'ARCHIVED', 'UNPUBLISH');
  }

  async republish(id: string) {
    const current = await this.get(id);
    assertCanRepublish(current.status, current.publishedAt);
    return this.setStatus(current, 'PUBLISHED', 'PUBLISH');
  }

  private setStatus(current: DiseaseRow, status: DiseaseRow['status'], action: string) {
    return this.db.transaction(async (tx) => {
      const row = await this.repo.update(tx, current.id, { status });
      await this.audit.record(tx, {
        action,
        resourceType: RESOURCE,
        resourceId: current.id,
        before: { status: current.status },
        after: { status },
      });
      return row;
    });
  }

  private async resolveSlug(slug: string | undefined, name: string): Promise<string> {
    const exists = (s: string) => this.repo.slugExists(s);
    if (slug) {
      await assertSlugAvailable(slug, exists);
      return slug;
    }
    return uniqueSlug(name, exists, 220);
  }

  /* ---------------- Public ---------------- */

  async publicList(query: PublicAlphaListQuery) {
    const { rows, total } = await this.repo.publicList(query, this.publicConfig.hideSample);
    return toPage(rows, total, query.page, query.pageSize);
  }

  async publicDetail(slug: string) {
    const row = await this.repo.findPublicBySlug(slug, this.publicConfig.hideSample);
    if (!row) {
      const movedId = await this.redirects.findEntityId('DISEASE', slug);
      const moved = movedId ? await this.repo.findById(movedId) : undefined;
      if (moved?.status === 'PUBLISHED') return { redirectTo: `/benh-ly/${moved.slug}` };
      throw Errors.notFound('Bệnh lý');
    }
    const [lookups, productPage] = await Promise.all([
      loadProvenanceLookups(this.db, [row]),
      this.cards.page(this.relatedTo(row.id), 'name', 1, 1),
    ]);
    return {
      id: row.id,
      slug: row.slug,
      name: row.name,
      otherNames: row.otherNames,
      icd10Code: row.icd10Code,
      summary: row.summary,
      contentHtml: row.contentHtml,
      isSample: row.isSample,
      productCount: productPage.meta.total,
      provenance: toProvenance(row, lookups),
      publishedAt: row.publishedAt,
      updatedAt: row.updatedAt,
    };
  }

  /**
   * Sản phẩm liên quan THEO NGUỒN CÔNG BỐ, kèm relationType và nguồn.
   * Không phải khuyến nghị điều trị (PROJECT_OVERVIEW §6.1).
   */
  async publicProducts(slug: string, query: PublicProductListQuery) {
    const row = await this.repo.findPublicBySlug(slug, this.publicConfig.hideSample);
    if (!row) throw Errors.notFound('Bệnh lý');
    const page = await this.cards.page(
      this.relatedTo(row.id),
      query.sort,
      query.page,
      query.pageSize,
    );
    const ids = page.data.map((p) => p.id);
    const links = ids.length
      ? await this.db
          .select()
          .from(productDiseases)
          .where(
            and(eq(productDiseases.diseaseId, row.id), inArray(productDiseases.productId, ids)),
          )
      : [];
    const lookups = await loadProvenanceLookups(this.db, links);
    const byProduct = new Map(links.map((l) => [l.productId, l]));
    return {
      ...page,
      data: page.data.map((p) => {
        const link = byProduct.get(p.id);
        return {
          ...p,
          relationType: link?.relationType ?? null,
          relationProvenance: link ? toProvenance(link, lookups) : null,
        };
      }),
    };
  }

  private relatedTo(diseaseId: string) {
    return sql`EXISTS (SELECT 1 FROM ${productDiseases} WHERE ${productDiseases.productId} = ${products.id} AND ${productDiseases.diseaseId} = ${diseaseId})`;
  }
}
