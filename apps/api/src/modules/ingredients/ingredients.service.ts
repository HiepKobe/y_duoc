import { Injectable, type OnModuleInit } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import {
  SAMPLE_PREFIX,
  type AdminContentListQuery,
  type CreateIngredientInput,
  type PublicAlphaListQuery,
  type PublicProductListQuery,
  type UpdateIngredientInput,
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
import { ingredients, productIngredients, products } from '../../database/schema/index.js';
import { ProductCardsRepository } from '../products/product-cards.repository.js';
import { ProductSearchIndexer } from '../products/product-search.indexer.js';
import { ContentWorkflowService, type EditResult } from '../reviews/content-workflow.service.js';
import type { RevisionOp, WorkflowAdapter } from '../reviews/workflow.types.js';
import { IngredientsRepository, type IngredientRow } from './ingredients.repository.js';

const RESOURCE = 'ingredient';
const ENTITY = 'INGREDIENT';

@Injectable()
export class IngredientsService implements OnModuleInit {
  constructor(
    @InjectDb() private readonly db: Db,
    private readonly repo: IngredientsRepository,
    private readonly audit: AuditService,
    private readonly cards: ProductCardsRepository,
    private readonly indexer: ProductSearchIndexer,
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

  async get(id: string, includeDeleted = false): Promise<IngredientRow> {
    const row = await this.repo.findById(id, { includeDeleted });
    if (!row) throw Errors.notFound('Hoạt chất');
    return row;
  }

  async create(input: CreateIngredientInput) {
    const slug = await this.resolveSlug(input.slug, input.name);
    return this.db.transaction(async (tx) => {
      const row = await this.repo.insert(tx, {
        name: input.name,
        nameEn: input.nameEn ?? null,
        otherNames: input.otherNames ?? [],
        slug,
        atcCode: input.atcCode ?? null,
        descriptionHtml: input.descriptionHtml ? sanitizeRichText(input.descriptionHtml) : null,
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

  async update(id: string, input: UpdateIngredientInput): Promise<EditResult<IngredientRow>> {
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
    current: IngredientRow,
    input: UpdateIngredientInput,
    status?: IngredientRow['status'],
  ): Promise<IngredientRow> {
    const row = await this.repo.update(tx, current.id, {
      ...(input.name !== undefined && { name: input.name }),
      ...(input.nameEn !== undefined && { nameEn: input.nameEn }),
      ...(input.otherNames !== undefined && { otherNames: input.otherNames }),
      ...(input.slug !== undefined && { slug: input.slug }),
      ...(input.atcCode !== undefined && { atcCode: input.atcCode }),
      ...(input.descriptionHtml !== undefined && {
        descriptionHtml: input.descriptionHtml ? sanitizeRichText(input.descriptionHtml) : null,
      }),
      ...(input.isSample !== undefined && { isSample: input.isSample }),
      ...pickProvenancePatch(input),
      ...(status && { status }),
      // Mọi chỉnh sửa nội dung → chờ xác minh lại.
      verificationStatus: 'PENDING',
      verifiedBy: null,
      verifiedAt: null,
    });
    if (row.slug !== current.slug && current.publishedAt) {
      await this.redirects.recordChange(tx, 'INGREDIENT', current.id, current.slug, row.slug);
    }
    if (
      row.name !== current.name ||
      row.nameEn !== current.nameEn ||
      input.otherNames !== undefined
    ) {
      await this.indexer.refreshMany(tx, await this.repo.productIds(tx, current.id));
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
      await lockRow(tx, ingredients, id);
      return this.repo.findById(id, { includeDeleted: true }, tx);
    };
    return {
      entityType: ENTITY,
      resource: RESOURCE,
      label: 'Hoạt chất',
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
        if (!current) throw Errors.notFound('Hoạt chất');
        await this.writeUpdate(tx, current, op.payload as UpdateIngredientInput);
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
    if (used > 0) throw Errors.referenceConflict(`Hoạt chất đang có trong ${used} sản phẩm`);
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
    if (!current.deletedAt) throw Errors.invalidTransition('Hoạt chất chưa bị xóa');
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

  private setStatus(current: IngredientRow, status: IngredientRow['status'], action: string) {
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
      const movedId = await this.redirects.findEntityId('INGREDIENT', slug);
      const moved = movedId ? await this.repo.findById(movedId) : undefined;
      if (moved?.status === 'PUBLISHED') return { redirectTo: `/hoat-chat/${moved.slug}` };
      throw Errors.notFound('Hoạt chất');
    }
    const [lookups, productPage] = await Promise.all([
      loadProvenanceLookups(this.db, [row]),
      this.cards.page(this.containsIngredient(row.id), 'name', 1, 1),
    ]);
    return {
      id: row.id,
      slug: row.slug,
      name: row.name,
      nameEn: row.nameEn,
      otherNames: row.otherNames,
      atcCode: row.atcCode,
      descriptionHtml: row.descriptionHtml,
      isSample: row.isSample,
      productCount: productPage.meta.total,
      provenance: toProvenance(row, lookups),
      publishedAt: row.publishedAt,
      updatedAt: row.updatedAt,
    };
  }

  async publicProducts(slug: string, query: PublicProductListQuery) {
    const row = await this.repo.findPublicBySlug(slug, this.publicConfig.hideSample);
    if (!row) throw Errors.notFound('Hoạt chất');
    return this.cards.page(this.containsIngredient(row.id), query.sort, query.page, query.pageSize);
  }

  private containsIngredient(ingredientId: string) {
    return sql`EXISTS (SELECT 1 FROM ${productIngredients} WHERE ${productIngredients.productId} = ${products.id} AND ${productIngredients.ingredientId} = ${ingredientId})`;
  }
}
