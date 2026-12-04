import { Injectable } from '@nestjs/common';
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
  type UpdateProductInput,
} from '@yduoc/shared';
import { AuditService, diffFields } from '../../audit/audit.service.js';
import {
  assertCanRepublish,
  assertCanUnpublish,
  statusAfterEdit,
} from '../../common/content/content-status.js';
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
import { InjectDb, type Db, type Tx } from '../../database/database.module.js';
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
  productImages,
  productIngredients,
  productReferences,
  products,
} from '../../database/schema/index.js';
import { ProductCardsRepository } from './product-cards.repository.js';
import { ProductSearchIndexer } from './product-search.indexer.js';
import { ProductsRepository, type ProductRow } from './products.repository.js';

const RESOURCE = 'product';
const RESET_VERIFICATION = {
  verificationStatus: 'PENDING' as const,
  verifiedBy: null,
  verifiedAt: null,
};

@Injectable()
export class ProductsService {
  constructor(
    @InjectDb() private readonly db: Db,
    private readonly repo: ProductsRepository,
    private readonly audit: AuditService,
    private readonly cards: ProductCardsRepository,
    private readonly indexer: ProductSearchIndexer,
    private readonly redirects: SlugRedirectService,
  ) {}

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

  async update(id: string, input: UpdateProductInput) {
    const current = await this.get(id);
    const status = statusAfterEdit(current.status);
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
    const { categoryIds, primaryCategoryId, ...fields } = input;
    return this.db.transaction(async (tx) => {
      const row = await this.repo.update(tx, id, {
        ...fields,
        ...pickProvenancePatch(input),
        ...RESET_VERIFICATION,
        status,
        updatedBy: requestContext.actorId(),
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
      await this.indexer.refresh(tx, id);
      await this.audit.record(tx, {
        action: 'UPDATE',
        resourceType: RESOURCE,
        resourceId: id,
        ...diffFields(current, row),
      });
      return row;
    });
  }

  async setFact(id: string, factType: FactType, input: ProductFactInput) {
    const html = sanitizeRichText(input.html);
    const text = htmlToText(html);
    if (!text)
      throw Errors.validation([
        { field: 'html', code: 'empty', message: 'Nội dung trống sau khi làm sạch HTML' },
      ]);
    await this.assertSource(input.dataSourceId);
    return this.editChildren(id, { factType }, async (tx) => {
      const fact = await this.repo.upsertFact(tx, {
        productId: id,
        factType,
        contentHtml: html,
        contentText: text,
        updatedBy: requestContext.actorId(),
        ...provenanceFromInput(input),
      });
      return fact;
    });
  }

  async deleteFact(id: string, factType: FactType): Promise<void> {
    await this.editChildren(id, { factType, deleted: true }, async (tx) => {
      if (!(await this.repo.deleteFact(tx, id, factType))) throw Errors.notFound('Thông tin này');
    });
  }

  async setIngredients(id: string, rows: ProductIngredientsInput) {
    await this.assertExist(
      ingredients,
      rows.map((r) => r.ingredientId),
      'ingredientId',
      'Hoạt chất',
    );
    await this.assertSources(rows.map((r) => r.dataSourceId));
    return this.editChildren(id, { ingredients: rows.length }, async (tx) => {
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
    });
  }

  async setDiseases(id: string, rows: ProductDiseasesInput) {
    await this.assertExist(
      diseases,
      rows.map((r) => r.diseaseId),
      'diseaseId',
      'Bệnh lý',
    );
    await this.assertSources(rows.map((r) => r.dataSourceId));
    return this.editChildren(id, { diseases: rows.length }, async (tx) => {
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
    });
  }

  async setCategories(id: string, input: ProductCategoriesInput) {
    await this.assertExist(categories, input.categoryIds, 'categoryIds', 'Danh mục');
    return this.editChildren(id, { categories: input.categoryIds }, async (tx) => {
      await this.writeCategories(tx, id, input.categoryIds, input.primaryCategoryId);
      const rows = await this.repo.categoryLinks(id, tx);
      return rows.map((c) => ({
        id: c.category.id,
        name: c.category.name,
        isPrimary: c.link.isPrimary,
      }));
    });
  }

  async setImages(id: string, rows: ProductImagesInput) {
    await this.assertExist(
      mediaFiles,
      rows.map((r) => r.mediaId),
      'mediaId',
      'Ảnh',
    );
    return this.editChildren(id, { images: rows.length }, async (tx) => {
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
    });
  }

  async setReferences(id: string, rows: ProductReferencesInput) {
    await this.assertSources(rows.map((r) => r.dataSourceId));
    return this.editChildren(id, { references: rows.length }, async (tx) => {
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
    });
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

  /**
   * Sửa dữ liệu con (fact, hoạt chất, …) = sửa nội dung sản phẩm:
   * cùng luật trạng thái, đặt lại xác minh của sản phẩm, cập nhật chỉ mục, ghi audit.
   */
  private async editChildren<T>(
    id: string,
    metadata: Record<string, unknown>,
    fn: (tx: Tx) => Promise<T>,
  ): Promise<T> {
    const current = await this.get(id);
    const status = statusAfterEdit(current.status);
    return this.db.transaction(async (tx) => {
      const result = await fn(tx);
      await this.repo.update(tx, id, {
        status,
        ...RESET_VERIFICATION,
        updatedBy: requestContext.actorId(),
      });
      await this.indexer.refresh(tx, id);
      await this.audit.record(tx, {
        action: 'UPDATE',
        resourceType: RESOURCE,
        resourceId: id,
        metadata,
      });
      return result;
    });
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
