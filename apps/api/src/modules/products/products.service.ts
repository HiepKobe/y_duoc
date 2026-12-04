import { Injectable, type OnModuleInit } from '@nestjs/common';
import { and, eq, ne, notInArray, sql } from 'drizzle-orm';
import {
  FACT_TYPES,
  SAMPLE_PREFIX,
  type AdminProductListQuery,
  type CreateProductInput,
  type FactType,
  type ProductCategoriesInput,
  type ProductDiseasesInput,
  type ProductFactInput,
  type ProductImagesInput,
  type ProductIngredientsInput,
  type ProductReferencesInput,
  type ApiErrorDetail,
  type ApproveReviewInput,
  type ReviewVerificationChoice,
  type UpdateProductInput,
} from '@yduoc/shared';
import { AuditService, diffFields } from '../../audit/audit.service.js';
import { assertCanRepublish, assertCanUnpublish } from '../../common/content/content-status.js';
import {
  loadProvenanceLookups,
  pickProvenancePatch,
  provenanceFromInput,
  toProvenance,
} from '../../common/content/provenance.js';
import { SlugRedirectService } from '../../common/content/slug-redirect.service.js';
import { requestContext } from '../../common/context/request-context.js';
import { Errors } from '../../common/errors/app-exception.js';
import { toPage } from '../../common/http/pagination.js';
import { htmlToText, sanitizeRichText } from '../../common/utils/html.js';
import { assertSlugAvailable, uniqueSlug } from '../../common/utils/slug.js';
import { lockRow } from '../../common/db/query.js';
import { InjectDb, type Db, type DbExecutor, type Tx } from '../../database/database.module.js';
import {
  administrationRoutes,
  categories,
  dataSources,
  diseases,
  dosageForms,
  ingredients,
  manufacturers,
  mediaFiles,
  productCategories,
  productDiseases,
  productFacts,
  productImages,
  productIngredients,
  productReferences,
  products,
} from '../../database/schema/index.js';
import { ContentWorkflowService, type EditResult } from '../reviews/content-workflow.service.js';
import type { RevisionOp, WorkflowAdapter } from '../reviews/workflow.types.js';
import { ProductCardsRepository } from './product-cards.repository.js';
import { ProductSearchIndexer } from './product-search.indexer.js';
import { ProductsRepository, type ProductRow } from './products.repository.js';

const RESOURCE = 'product';
const ENTITY = 'PRODUCT';

type ProductFactRow = typeof productFacts.$inferSelect;

/** Tóm tắt thao tác cho audit (không ghi nguyên nội dung HTML). */
function opSummary(op: RevisionOp): Record<string, unknown> {
  const payload = op.payload as Record<string, unknown> | unknown[];
  if (Array.isArray(payload)) return { count: payload.length };
  if (op.kind === 'fact' || op.kind === 'deleteFact') return { factType: payload.factType };
  if (op.kind === 'categories') return { categoryIds: payload.categoryIds };
  return {};
}
const RESET_VERIFICATION = {
  verificationStatus: 'PENDING' as const,
  verifiedBy: null,
  verifiedAt: null,
};

@Injectable()
export class ProductsService implements OnModuleInit {
  constructor(
    @InjectDb() private readonly db: Db,
    private readonly repo: ProductsRepository,
    private readonly audit: AuditService,
    private readonly cards: ProductCardsRepository,
    private readonly indexer: ProductSearchIndexer,
    private readonly redirects: SlugRedirectService,
    private readonly workflow: ContentWorkflowService,
  ) {}

  onModuleInit(): void {
    this.workflow.register(this.workflowAdapter());
  }

  /* ================= Admin ================= */

  async adminList(query: AdminProductListQuery) {
    const { rows, total } = await this.repo.adminList(query);
    return toPage(rows, total, query.page, query.pageSize);
  }

  async get(id: string, includeDeleted = false): Promise<ProductRow> {
    const row = await this.repo.findById(id, { includeDeleted });
    if (!row) throw Errors.notFound('Sản phẩm');
    return row;
  }

  /** Bản làm việc đầy đủ cho form admin. */
  async adminDetail(id: string) {
    const row = await this.get(id);
    const [facts, ingredientRows, diseaseRows, categoryRows, images, references] =
      await Promise.all([
        this.repo.facts(id),
        this.repo.ingredients(id),
        this.repo.diseases(id),
        this.repo.categoryLinks(id),
        this.repo.images(id),
        this.repo.references(id),
      ]);
    return {
      ...row,
      pendingRevision: await this.workflow.pendingOf(ENTITY, id),
      facts,
      ingredients: ingredientRows,
      diseases: diseaseRows,
      categories: categoryRows.map((c) => ({
        id: c.category.id,
        name: c.category.name,
        isPrimary: c.link.isPrimary,
      })),
      images,
      references,
    };
  }

  async create(input: CreateProductInput) {
    await this.assertRefs(input);
    if (
      input.registrationNumber &&
      (await this.repo.exists('registrationNumber', input.registrationNumber))
    ) {
      throw Errors.conflict('Số đăng ký đã tồn tại', [
        {
          field: 'registrationNumber',
          code: 'duplicate',
          message: 'Số đăng ký đã được dùng cho sản phẩm khác',
        },
      ]);
    }
    const slug = await this.resolveSlug(input.slug, input.name);
    const code = await this.resolveCode(input.code);
    const actor = requestContext.actorId();
    return this.db.transaction(async (tx) => {
      const row = await this.repo.insert(tx, {
        code,
        slug,
        name: input.name,
        tradeName: input.tradeName ?? null,
        productType: input.productType,
        prescriptionType: input.prescriptionType ?? 'UNKNOWN',
        manufacturerId: input.manufacturerId ?? null,
        originCountryCode: input.originCountryCode ?? null,
        dosageFormId: input.dosageFormId ?? null,
        administrationRouteId: input.administrationRouteId ?? null,
        packaging: input.packaging ?? null,
        shortDescription: input.shortDescription ?? null,
        registrationNumber: input.registrationNumber ?? null,
        registrationStatus: input.registrationStatus ?? 'UNKNOWN',
        registrationIssuedAt: input.registrationIssuedAt ?? null,
        registrationExpiresAt: input.registrationExpiresAt ?? null,
        seoTitle: input.seoTitle ?? null,
        seoDescription: input.seoDescription ?? null,
        isSample: input.isSample ?? false,
        status: 'DRAFT',
        createdBy: actor,
        updatedBy: actor,
        ...provenanceFromInput(input),
      });
      if (input.categoryIds?.length) {
        await this.writeCategories(
          tx,
          row.id,
          input.categoryIds,
          input.primaryCategoryId ?? input.categoryIds[0] ?? null,
        );
      }
      await this.indexer.refresh(tx, row.id);
      await this.audit.record(tx, {
        action: 'CREATE',
        resourceType: RESOURCE,
        resourceId: row.id,
        after: row,
      });
      return row;
    });
  }

  async update(id: string, input: UpdateProductInput): Promise<EditResult<ProductRow>> {
    const current = await this.get(id);
    await this.workflow.editMode(ENTITY, id, current.status);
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
    await this.assertRefs(input);
    if (input.slug && input.slug !== current.slug) {
      await assertSlugAvailable(input.slug, (s) => this.repo.exists('slug', s, id));
    }
    if (
      input.code &&
      input.code !== current.code &&
      (await this.repo.exists('code', input.code, id))
    ) {
      throw Errors.conflict('Mã sản phẩm đã tồn tại', [
        { field: 'code', code: 'duplicate', message: 'Mã đã được dùng' },
      ]);
    }
    if (
      input.registrationNumber &&
      input.registrationNumber !== current.registrationNumber &&
      (await this.repo.exists('registrationNumber', input.registrationNumber, id))
    ) {
      throw Errors.conflict('Số đăng ký đã tồn tại', [
        {
          field: 'registrationNumber',
          code: 'duplicate',
          message: 'Số đăng ký đã được dùng cho sản phẩm khác',
        },
      ]);
    }
    // Số đăng ký thật phải luôn có nguồn (kể cả khi PATCH chỉ một phần).
    const merged = {
      registrationNumber:
        input.registrationNumber !== undefined
          ? input.registrationNumber
          : current.registrationNumber,
      dataSourceId: input.dataSourceId !== undefined ? input.dataSourceId : current.dataSourceId,
      sourceUrl: input.sourceUrl !== undefined ? input.sourceUrl : current.sourceUrl,
    };
    if (merged.registrationNumber && !merged.dataSourceId && !merged.sourceUrl) {
      throw Errors.validation([
        {
          field: 'registrationNumber',
          code: 'source_required',
          message: 'Số đăng ký lưu hành phải kèm nguồn',
        },
      ]);
    }
    return this.edit<ProductRow>(current, { kind: 'update', payload: input });
  }

  async setFact(id: string, factType: FactType, input: ProductFactInput) {
    const html = sanitizeRichText(input.html);
    if (!htmlToText(html))
      throw Errors.validation([
        { field: 'html', code: 'empty', message: 'Nội dung trống sau khi làm sạch HTML' },
      ]);
    await this.assertSource(input.dataSourceId);
    return this.edit<ProductFactRow>(await this.get(id), {
      kind: 'fact',
      payload: { factType, input },
    });
  }

  async deleteFact(id: string, factType: FactType) {
    const current = await this.get(id);
    const facts = await this.repo.facts(id);
    if (!facts.some((f) => f.factType === factType)) throw Errors.notFound('Thông tin này');
    return this.edit<null>(current, { kind: 'deleteFact', payload: { factType } });
  }

  async setIngredients(id: string, rows: ProductIngredientsInput) {
    await this.assertExist(
      ingredients,
      rows.map((r) => r.ingredientId),
      'ingredientId',
      'Hoạt chất',
    );
    await this.assertSources(rows.map((r) => r.dataSourceId));
    return this.edit<unknown[]>(await this.get(id), { kind: 'ingredients', payload: rows });
  }

  async setDiseases(id: string, rows: ProductDiseasesInput) {
    await this.assertExist(
      diseases,
      rows.map((r) => r.diseaseId),
      'diseaseId',
      'Bệnh lý',
    );
    await this.assertSources(rows.map((r) => r.dataSourceId));
    return this.edit<unknown[]>(await this.get(id), { kind: 'diseases', payload: rows });
  }

  async setCategories(id: string, input: ProductCategoriesInput) {
    await this.assertExist(categories, input.categoryIds, 'categoryIds', 'Danh mục');
    return this.edit<unknown[]>(await this.get(id), { kind: 'categories', payload: input });
  }

  async setImages(id: string, rows: ProductImagesInput) {
    await this.assertExist(
      mediaFiles,
      rows.map((r) => r.mediaId),
      'mediaId',
      'Ảnh',
    );
    return this.edit<unknown[]>(await this.get(id), { kind: 'images', payload: rows });
  }

  async setReferences(id: string, rows: ProductReferencesInput) {
    await this.assertSources(rows.map((r) => r.dataSourceId));
    return this.edit<unknown[]>(await this.get(id), { kind: 'references', payload: rows });
  }

  /**
   * Mọi chỉnh sửa sản phẩm (thông tin chính và dữ liệu con) đi qua đây:
   * - nháp / bị từ chối / đã ẩn: ghi ngay, đặt lại xác minh, cập nhật chỉ mục, audit;
   * - đã xuất bản: lưu vào revision chờ duyệt, bản public không đổi (WF-04).
   */
  private async edit<T>(current: ProductRow, op: RevisionOp): Promise<EditResult<T>> {
    const mode = await this.workflow.editMode(ENTITY, current.id, current.status);
    if (mode === 'revision') return this.workflow.proposeEdit<T>(ENTITY, current.id, op);
    const data = await this.db.transaction(async (tx) => {
      const result = await this.writeOp(tx, current.id, op);
      const row = await this.repo.update(tx, current.id, {
        status: ContentWorkflowService.statusAfterDirectEdit(current.status),
        ...RESET_VERIFICATION,
        updatedBy: requestContext.actorId(),
      });
      await this.indexer.refresh(tx, current.id);
      await this.audit.record(tx, {
        action: 'UPDATE',
        resourceType: RESOURCE,
        resourceId: current.id,
        ...(op.kind === 'update'
          ? diffFields(current, row)
          : { metadata: { op: op.kind, ...opSummary(op) } }),
      });
      return (op.kind === 'update' ? row : result) as T;
    });
    return { kind: 'applied', data };
  }

  /** Ghi một thao tác sửa (không kiểm tra trạng thái, không audit) – dùng cả khi duyệt revision. */
  private async writeOp(tx: Tx, id: string, op: RevisionOp): Promise<unknown> {
    const actor = requestContext.actorId();
    switch (op.kind) {
      case 'update': {
        const input = op.payload as UpdateProductInput;
        const current = await this.repo.findById(id, { includeDeleted: true }, tx);
        if (!current) throw Errors.notFound('Sản phẩm');
        const { categoryIds, primaryCategoryId, ...fields } = input;
        const row = await this.repo.update(tx, id, {
          ...fields,
          ...pickProvenancePatch(input),
          ...RESET_VERIFICATION,
          updatedBy: actor,
        });
        if (categoryIds !== undefined) {
          await this.writeCategories(
            tx,
            id,
            categoryIds,
            primaryCategoryId ?? categoryIds[0] ?? null,
          );
        }
        if (row.slug !== current.slug && current.publishedAt) {
          await this.redirects.recordChange(tx, 'PRODUCT', id, current.slug, row.slug);
        }
        return row;
      }
      case 'fact': {
        const { factType, input } = op.payload as { factType: FactType; input: ProductFactInput };
        const html = sanitizeRichText(input.html);
        return this.repo.upsertFact(tx, {
          productId: id,
          factType,
          contentHtml: html,
          contentText: htmlToText(html),
          updatedBy: actor,
          ...provenanceFromInput(input),
        });
      }
      case 'deleteFact': {
        const { factType } = op.payload as { factType: FactType };
        if (!(await this.repo.deleteFact(tx, id, factType))) throw Errors.notFound('Thông tin này');
        return null;
      }
      case 'ingredients': {
        const rows = op.payload as ProductIngredientsInput;
        await this.repo.replaceChildren(
          tx,
          productIngredients,
          id,
          rows.map((r, i) => ({
            productId: id,
            ingredientId: r.ingredientId,
            strengthValue: r.strengthValue ?? null,
            strengthUnit: r.strengthUnit ?? null,
            strengthBasis: r.strengthBasis ?? null,
            strengthText: r.strengthText ?? null,
            isActive: r.isActive,
            sortOrder: r.sortOrder ?? i,
            ...provenanceFromInput(r),
          })),
        );
        return this.repo.ingredients(id, tx);
      }
      case 'diseases': {
        const rows = op.payload as ProductDiseasesInput;
        await this.repo.replaceChildren(
          tx,
          productDiseases,
          id,
          rows.map((r) => ({
            productId: id,
            diseaseId: r.diseaseId,
            relationType: r.relationType,
            ...provenanceFromInput(r),
          })),
        );
        return this.repo.diseases(id, tx);
      }
      case 'categories': {
        const input = op.payload as ProductCategoriesInput;
        await this.writeCategories(tx, id, input.categoryIds, input.primaryCategoryId);
        return this.categoryView(id, tx);
      }
      case 'images': {
        const rows = op.payload as ProductImagesInput;
        const hasPrimary = rows.some((r) => r.isPrimary);
        await this.repo.replaceChildren(
          tx,
          productImages,
          id,
          rows.map((r, i) => ({
            productId: id,
            mediaId: r.mediaId,
            alt: r.alt ?? null,
            sortOrder: r.sortOrder ?? i,
            // Không chọn ảnh chính → ảnh đầu tiên là ảnh chính.
            isPrimary: hasPrimary ? r.isPrimary : i === 0,
          })),
        );
        return this.repo.images(id, tx);
      }
      case 'references': {
        const rows = op.payload as ProductReferencesInput;
        await this.repo.replaceChildren(
          tx,
          productReferences,
          id,
          rows.map((r, i) => ({
            productId: id,
            title: r.title,
            url: r.url ?? null,
            publisher: r.publisher ?? null,
            publishedOn: r.publishedOn ?? null,
            accessedAt: r.accessedAt ?? null,
            dataSourceId: r.dataSourceId ?? null,
            sortOrder: i,
          })),
        );
        return this.repo.references(id, tx);
      }
      default:
        throw new Error(`Thao tác không hỗ trợ: ${op.kind}`);
    }
  }

  private async categoryView(id: string, db: DbExecutor) {
    const rows = await this.repo.categoryLinks(id, db);
    return rows.map((c) => ({
      id: c.category.id,
      name: c.category.name,
      isPrimary: c.link.isPrimary,
    }));
  }

  submit(id: string) {
    return this.workflow.submit(ENTITY, id);
  }

  withdraw(id: string) {
    return this.workflow.withdraw(ENTITY, id);
  }

  async remove(id: string): Promise<void> {
    const current = await this.get(id);
    await this.db.transaction(async (tx) => {
      await this.repo.update(tx, id, {
        deletedAt: new Date(),
        updatedBy: requestContext.actorId(),
      });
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
    if (!current.deletedAt) throw Errors.invalidTransition('Sản phẩm chưa bị xóa');
    for (const column of ['slug', 'code'] as const) {
      if (await this.repo.exists(column, current[column], id)) {
        throw Errors.conflict(
          `${column === 'slug' ? 'Slug' : 'Mã'} đã được sản phẩm khác sử dụng; đổi trước khi khôi phục`,
        );
      }
    }
    if (
      current.registrationNumber &&
      (await this.repo.exists('registrationNumber', current.registrationNumber, id))
    ) {
      throw Errors.conflict('Số đăng ký đã được sản phẩm khác sử dụng');
    }
    return this.db.transaction(async (tx) => {
      const row = await this.repo.update(tx, id, {
        deletedAt: null,
        updatedBy: requestContext.actorId(),
      });
      await this.indexer.refresh(tx, id);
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

  private setStatus(current: ProductRow, status: ProductRow['status'], action: string) {
    return this.db.transaction(async (tx) => {
      const row = await this.repo.update(tx, current.id, {
        status,
        updatedBy: requestContext.actorId(),
      });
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

  /* ================= Quy trình duyệt ================= */

  /** Bản chụp đầy đủ để người duyệt so sánh (thông tin chính + dữ liệu con). */
  private async snapshot(tx: Tx, id: string): Promise<Record<string, unknown>> {
    const row = await this.repo.findById(id, { includeDeleted: true }, tx);
    if (!row) throw Errors.notFound('Sản phẩm');
    // Tuần tự: một transaction = một kết nối, không chạy truy vấn song song trên đó.
    const facts = await this.repo.facts(id, tx);
    const ingredientRows = await this.repo.ingredients(id, tx);
    const diseaseRows = await this.repo.diseases(id, tx);
    const categoryRows = await this.categoryView(id, tx);
    const images = await this.repo.images(id, tx);
    const references = await this.repo.references(id, tx);
    return {
      ...row,
      facts: facts.sort((a, b) => a.factType.localeCompare(b.factType)),
      ingredients: ingredientRows,
      diseases: diseaseRows,
      categories: categoryRows,
      images,
      references,
    };
  }

  /** Điều kiện gửi duyệt: có danh mục; mọi thông tin y khoa có nội dung đều phải có nguồn. */
  private async validateForSubmit(tx: Tx, id: string): Promise<ApiErrorDetail[]> {
    const categoryRows = await this.repo.categoryLinks(id, tx);
    const facts = await this.repo.facts(id, tx);
    const errors: ApiErrorDetail[] = [];
    if (!categoryRows.length) {
      errors.push({ field: 'categoryIds', code: 'required', message: 'Chọn ít nhất một danh mục' });
    }
    for (const fact of facts) {
      if (!fact.dataSourceId && !fact.sourceUrl) {
        errors.push({
          field: `facts.${fact.factType}`,
          code: 'source_required',
          message: 'Thông tin y khoa phải có nguồn trước khi gửi duyệt',
        });
      }
    }
    return errors;
  }

  /** Đặt trạng thái xác minh cho fact / hoạt chất / bệnh lý theo lựa chọn của người duyệt. */
  private async verifyChildren(
    tx: Tx,
    id: string,
    input: ApproveReviewInput,
    reviewerId: string,
    at: Date,
  ): Promise<void> {
    const patch = (status: ReviewVerificationChoice) => ({
      verificationStatus: status,
      verifiedBy: status === 'PENDING' ? null : reviewerId,
      verifiedAt: status === 'PENDING' ? null : at,
    });
    const errors: ApiErrorDetail[] = [];
    const apply = async <R extends { dataSourceId: string | null; sourceUrl: string | null }>(
      field: string,
      key: string,
      status: ReviewVerificationChoice,
      find: () => Promise<R | undefined>,
      update: () => Promise<unknown>,
    ) => {
      const row = await find();
      if (!row) {
        errors.push({
          field: `${field}.${key}`,
          code: 'not_found',
          message: 'Không có trong sản phẩm',
        });
      } else if (status === 'VERIFIED' && !row.dataSourceId && !row.sourceUrl) {
        errors.push({
          field: `${field}.${key}`,
          code: 'source_required',
          message: 'Chỉ xác minh được thông tin có nguồn',
        });
      } else {
        await update();
      }
    };
    for (const [factType, status] of Object.entries(input.facts ?? {})) {
      const where = and(
        eq(productFacts.productId, id),
        eq(productFacts.factType, factType as FactType),
      );
      await apply(
        'facts',
        factType,
        status,
        async () => (await tx.select().from(productFacts).where(where))[0],
        () => tx.update(productFacts).set(patch(status)).where(where),
      );
    }
    for (const [ingredientId, status] of Object.entries(input.ingredients ?? {})) {
      const where = and(
        eq(productIngredients.productId, id),
        eq(productIngredients.ingredientId, ingredientId),
      );
      await apply(
        'ingredients',
        ingredientId,
        status,
        async () => (await tx.select().from(productIngredients).where(where))[0],
        () => tx.update(productIngredients).set(patch(status)).where(where),
      );
    }
    for (const [diseaseId, status] of Object.entries(input.diseases ?? {})) {
      const where = and(
        eq(productDiseases.productId, id),
        eq(productDiseases.diseaseId, diseaseId),
      );
      await apply(
        'diseases',
        diseaseId,
        status,
        async () => (await tx.select().from(productDiseases).where(where))[0],
        () => tx.update(productDiseases).set(patch(status)).where(where),
      );
    }
    if (errors.length) throw Errors.validation(errors, 'Không xác minh được một số thông tin');
  }

  private workflowAdapter(): WorkflowAdapter {
    return {
      entityType: ENTITY,
      resource: RESOURCE,
      label: 'Sản phẩm',
      lockState: async (tx, id) => {
        await lockRow(tx, products, id);
        const row = await this.repo.findById(id, { includeDeleted: true }, tx);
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
      snapshot: (tx, id) => this.snapshot(tx, id),
      validateForSubmit: (tx, id) => this.validateForSubmit(tx, id),
      applyOp: async (tx, id, op) => {
        await this.writeOp(tx, id, op);
      },
      setStatus: async (tx, id, status) => {
        await this.repo.update(tx, id, { status, updatedBy: requestContext.actorId() });
        await this.indexer.refresh(tx, id);
      },
      publish: async (tx, id, p) => {
        await this.repo.update(tx, id, {
          status: p.status,
          publishedAt: p.publishedAt,
          verificationStatus: p.verificationStatus,
          verifiedBy: p.verifiedBy,
          verifiedAt: p.verifiedAt,
          currentRevisionId: p.revisionId,
          updatedBy: requestContext.actorId(),
        });
      },
      verifyChildren: (tx, id, input, reviewerId, at) =>
        this.verifyChildren(tx, id, input, reviewerId, at),
      afterChange: (tx, id) => this.indexer.refresh(tx, id),
    };
  }

  private async writeCategories(
    tx: Tx,
    productId: string,
    categoryIds: string[],
    primaryId: string | null,
  ) {
    await this.repo.replaceChildren(
      tx,
      productCategories,
      productId,
      categoryIds.map((categoryId) => ({
        productId,
        categoryId,
        isPrimary: categoryId === primaryId,
      })),
    );
  }

  private async assertRefs(input: UpdateProductInput): Promise<void> {
    await Promise.all([
      this.assertExist(
        manufacturers,
        input.manufacturerId ? [input.manufacturerId] : [],
        'manufacturerId',
        'Nhà sản xuất',
      ),
      this.assertExist(
        dosageForms,
        input.dosageFormId ? [input.dosageFormId] : [],
        'dosageFormId',
        'Dạng bào chế',
      ),
      this.assertExist(
        administrationRoutes,
        input.administrationRouteId ? [input.administrationRouteId] : [],
        'administrationRouteId',
        'Đường dùng',
      ),
      this.assertExist(categories, input.categoryIds ?? [], 'categoryIds', 'Danh mục'),
      this.assertSource(input.dataSourceId),
    ]);
  }

  private async assertExist(
    table: Parameters<ProductsRepository['missingIds']>[0],
    ids: (string | null | undefined)[],
    field: string,
    label: string,
  ): Promise<void> {
    const missing = await this.repo.missingIds(
      table,
      ids.filter((v): v is string => !!v),
    );
    if (missing.length) {
      throw Errors.validation(
        missing.map((mid) => ({
          field,
          code: 'not_found',
          message: `${label} không tồn tại: ${mid}`,
        })),
      );
    }
  }

  private assertSource(id: string | null | undefined): Promise<void> {
    return this.assertExist(dataSources, [id], 'dataSourceId', 'Nguồn dữ liệu');
  }

  private assertSources(ids: (string | null | undefined)[]): Promise<void> {
    return this.assertExist(dataSources, ids, 'dataSourceId', 'Nguồn dữ liệu');
  }

  private async resolveSlug(slug: string | undefined, name: string): Promise<string> {
    const exists = (s: string) => this.repo.exists('slug', s);
    if (slug) {
      await assertSlugAvailable(slug, exists);
      return slug;
    }
    return uniqueSlug(name, exists, 260);
  }

  private async resolveCode(code: string | undefined): Promise<string> {
    if (code) {
      if (await this.repo.exists('code', code)) {
        throw Errors.conflict('Mã sản phẩm đã tồn tại', [
          { field: 'code', code: 'duplicate', message: 'Mã đã được dùng' },
        ]);
      }
      return code;
    }
    let candidate = await this.repo.nextCodeCandidate();
    for (let i = 0; i < 20 && (await this.repo.exists('code', candidate)); i++) {
      candidate = `SP-${String(Number(candidate.slice(3)) + 1).padStart(6, '0')}`;
    }
    return candidate;
  }

  /* ================= Public ================= */

  async publicDetail(slug: string) {
    const row = await this.repo.findBySlug(slug, this.cards.visible());
    if (!row) {
      const movedId = await this.redirects.findEntityId('PRODUCT', slug);
      if (movedId) {
        const [moved] = await this.db
          .select({ slug: products.slug })
          .from(products)
          .where(and(eq(products.id, movedId), this.cards.visible()));
        if (moved) return { redirectTo: `/san-pham/${moved.slug}` };
      }
      throw Errors.notFound('Sản phẩm');
    }
    const id = row.id;
    const [refs, facts, ingredientRows, diseaseRows, categoryRows, imageRows, references] =
      await Promise.all([
        this.repo.refs(row),
        this.repo.facts(id),
        this.db
          .select({ link: productIngredients, ingredient: ingredients })
          .from(productIngredients)
          .innerJoin(ingredients, eq(ingredients.id, productIngredients.ingredientId))
          .where(eq(productIngredients.productId, id))
          .orderBy(productIngredients.sortOrder),
        this.db
          .select({ link: productDiseases, disease: diseases })
          .from(productDiseases)
          .innerJoin(diseases, eq(diseases.id, productDiseases.diseaseId))
          .where(eq(productDiseases.productId, id)),
        this.repo.categoryLinks(id),
        this.db
          .select({ image: productImages, media: mediaFiles })
          .from(productImages)
          .innerJoin(mediaFiles, eq(mediaFiles.id, productImages.mediaId))
          .where(eq(productImages.productId, id))
          .orderBy(sql`${productImages.isPrimary} desc`, productImages.sortOrder),
        this.repo.references(id),
      ]);
    const lookups = await loadProvenanceLookups(this.db, [
      row,
      ...facts,
      ...ingredientRows.map((r) => r.link),
      ...diseaseRows.map((r) => r.link),
    ]);
    // Liên kết chỉ hiển thị khi thực thể đích cũng public (tránh lộ bản nháp).
    const isPublished = (e: { status: string; deletedAt: Date | null }) =>
      e.status === 'PUBLISHED' && !e.deletedAt;
    const factMap = Object.fromEntries(FACT_TYPES.map((t) => [t, null])) as Record<
      FactType,
      unknown
    >;
    for (const f of facts) {
      factMap[f.factType] = {
        html: f.contentHtml,
        updatedAt: f.updatedAt,
        provenance: toProvenance(f, lookups),
      };
    }
    const m = refs.manufacturer;
    const manufacturerVisible = m && !m.deletedAt && m.status === 'ACTIVE';
    return {
      id,
      code: row.code,
      slug: row.slug,
      name: row.name,
      tradeName: row.tradeName,
      isSample: row.isSample,
      productType: row.productType,
      prescriptionType: row.prescriptionType,
      shortDescription: row.shortDescription,
      dosageForm: refs.dosageForm ?? null,
      administrationRoute: refs.route ?? null,
      packaging: row.packaging,
      originCountry: refs.country ?? null,
      manufacturer: manufacturerVisible
        ? {
            slug: m.slug,
            name: m.name,
            country: m.countryCode ? { code: m.countryCode, name: m.countryName } : null,
          }
        : null,
      registration: {
        number: row.registrationNumber,
        status: row.registrationStatus,
        issuedAt: row.registrationIssuedAt,
        expiresAt: row.registrationExpiresAt,
      },
      categories: categoryRows
        .filter((c) => c.category.status === 'ACTIVE' && !c.category.deletedAt)
        .map((c) => ({
          slug: c.category.slug,
          name: c.category.name,
          isPrimary: c.link.isPrimary,
        })),
      images: imageRows.map((r) => ({
        ...this.cards.imageView(r.media, r.image.alt),
        isPrimary: r.image.isPrimary,
      })),
      ingredients: ingredientRows.map(({ link, ingredient }) => ({
        ingredient: {
          slug: ingredient.slug,
          name: ingredient.name,
          linkable: isPublished(ingredient),
        },
        strength:
          link.strengthValue != null || link.strengthText
            ? {
                value: link.strengthValue,
                unit: link.strengthUnit,
                basis: link.strengthBasis,
                text: link.strengthText,
              }
            : null,
        isActive: link.isActive,
        provenance: toProvenance(link, lookups),
      })),
      facts: factMap,
      diseases: diseaseRows.map(({ link, disease }) => ({
        disease: { slug: disease.slug, name: disease.name, linkable: isPublished(disease) },
        relationType: link.relationType,
        provenance: toProvenance(link, lookups),
      })),
      references: references.map((r) => ({
        title: r.title,
        url: r.url,
        publisher: r.publisher,
        publishedOn: r.publishedOn,
        accessedAt: r.accessedAt,
      })),
      provenance: toProvenance(row, lookups),
      publishedAt: row.publishedAt,
      updatedAt: row.updatedAt,
      seo: { title: row.seoTitle, description: row.seoDescription, noindex: row.isSample },
    };
  }

  /** Cùng hoạt chất trước, sau đó cùng danh mục; tối đa 8. */
  async related(slug: string) {
    const row = await this.repo.findBySlug(slug, this.cards.visible());
    if (!row) throw Errors.notFound('Sản phẩm');
    const limit = 8;
    const sameIngredient = await this.cards.list(
      and(
        ne(products.id, row.id),
        sql`EXISTS (SELECT 1 FROM ${productIngredients} a JOIN ${productIngredients} b ON a.ingredient_id = b.ingredient_id
                    WHERE a.product_id = ${row.id} AND b.product_id = ${products.id} AND a.is_active AND b.is_active)`,
      ),
      '-views',
      limit,
    );
    if (sameIngredient.length >= limit) return sameIngredient;
    const exclude = [row.id, ...sameIngredient.map((p) => p.id)];
    const sameCategory = await this.cards.list(
      and(
        notInArray(products.id, exclude),
        sql`EXISTS (SELECT 1 FROM ${productCategories} a JOIN ${productCategories} b ON a.category_id = b.category_id
                    WHERE a.product_id = ${row.id} AND b.product_id = ${products.id})`,
      ),
      '-views',
      limit - sameIngredient.length,
    );
    return [...sameIngredient, ...sameCategory];
  }
}
