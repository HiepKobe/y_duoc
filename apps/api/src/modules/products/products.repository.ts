import { Injectable } from '@nestjs/common';
import {
  and,
  asc,
  count,
  desc,
  eq,
  inArray,
  isNull,
  ne,
  or,
  sql,
  type AnyColumn,
  type SQL,
} from 'drizzle-orm';
import type { PgColumn, PgTable } from 'drizzle-orm/pg-core';
import { normalizeVi, type AdminProductListQuery, type FactType } from '@yduoc/shared';
import { compact, deletedFilter, escapeLike } from '../../common/db/query.js';
import { pageOffset } from '../../common/http/pagination.js';
import { InjectDb, type Db, type DbExecutor } from '../../database/database.module.js';
import {
  administrationRoutes,
  categories,
  countries,
  dosageForms,
  manufacturers,
  productCategories,
  productDiseases,
  productFacts,
  productImages,
  productIngredients,
  productReferences,
  products,
} from '../../database/schema/index.js';

export type ProductRow = typeof products.$inferSelect;
export type ProductInsert = typeof products.$inferInsert;

const SORT: Record<AdminProductListQuery['sort'], SQL> = {
  '-updatedAt': desc(products.updatedAt),
  updatedAt: asc(products.updatedAt),
  name: asc(products.name),
  '-name': desc(products.name),
  '-createdAt': desc(products.createdAt),
  code: asc(products.code),
};

@Injectable()
export class ProductsRepository {
  constructor(@InjectDb() private readonly db: Db) {}

  async adminList(query: AdminProductListQuery) {
    const q = query.q?.trim();
    const where = and(
      ...compact<SQL>([
        deletedFilter(products, query.includeDeleted),
        q ? this.keywordFilter(q) : undefined,
        query.status ? eq(products.status, query.status) : undefined,
        query.verificationStatus
          ? eq(products.verificationStatus, query.verificationStatus)
          : undefined,
        query.type ? eq(products.productType, query.type) : undefined,
        query.manufacturerId ? eq(products.manufacturerId, query.manufacturerId) : undefined,
        query.isSample !== undefined ? eq(products.isSample, query.isSample) : undefined,
        query.categoryId
          ? sql`EXISTS (SELECT 1 FROM ${productCategories} WHERE ${productCategories.productId} = ${products.id} AND ${productCategories.categoryId} = ${query.categoryId})`
          : undefined,
      ]),
    );
    const [rows, [total]] = await Promise.all([
      this.db
        .select({
          id: products.id,
          code: products.code,
          name: products.name,
          slug: products.slug,
          productType: products.productType,
          status: products.status,
          verificationStatus: products.verificationStatus,
          isSample: products.isSample,
          manufacturerName: manufacturers.name,
          updatedAt: products.updatedAt,
          publishedAt: products.publishedAt,
          deletedAt: products.deletedAt,
        })
        .from(products)
        .leftJoin(manufacturers, eq(manufacturers.id, products.manufacturerId))
        .where(where)
        .orderBy(SORT[query.sort], asc(products.id))
        .limit(query.pageSize)
        .offset(pageOffset(query.page, query.pageSize)),
      this.db.select({ value: count() }).from(products).where(where),
    ]);
    return { rows, total: total?.value ?? 0 };
  }

  /** Tìm theo tên (không dấu) hoặc mã sản phẩm. */
  private keywordFilter(q: string): SQL | undefined {
    const norm = normalizeVi(q);
    const conds = compact<SQL>([
      norm ? sql`vi_normalize(${products.name}) LIKE ${`%${escapeLike(norm)}%`}` : undefined,
      sql`${products.code} ILIKE ${`%${escapeLike(q)}%`}`,
    ]);
    return or(...conds);
  }

  async findById(id: string, opts: { includeDeleted?: boolean } = {}, db: DbExecutor = this.db) {
    const [row] = await db
      .select()
      .from(products)
      .where(and(eq(products.id, id), opts.includeDeleted ? undefined : isNull(products.deletedAt)))
      .limit(1);
    return row;
  }

  async findBySlug(slug: string, visible: SQL) {
    const [row] = await this.db
      .select()
      .from(products)
      .where(and(eq(products.slug, slug), visible))
      .limit(1);
    return row;
  }

  async exists(
    column: 'slug' | 'code' | 'registrationNumber',
    value: string,
    exceptId?: string,
  ): Promise<boolean> {
    const [row] = await this.db
      .select({ id: products.id })
      .from(products)
      .where(
        and(
          eq(products[column], value),
          isNull(products.deletedAt),
          exceptId ? ne(products.id, exceptId) : undefined,
        ),
      )
      .limit(1);
    return !!row;
  }

  async insert(db: DbExecutor, values: ProductInsert): Promise<ProductRow> {
    const [row] = await db.insert(products).values(values).returning();
    return row as ProductRow;
  }

  async update(db: DbExecutor, id: string, values: Partial<ProductInsert>): Promise<ProductRow> {
    const [row] = await db
      .update(products)
      .set({ ...values, updatedAt: new Date() })
      .where(eq(products.id, id))
      .returning();
    return row as ProductRow;
  }

  /** Trả về các id KHÔNG tồn tại (hoặc đã xóa mềm) trong bảng. */
  async missingIds(
    table: PgTable & { id: PgColumn; deletedAt?: PgColumn },
    ids: readonly string[],
    db: DbExecutor = this.db,
  ): Promise<string[]> {
    const unique = [...new Set(ids)];
    if (!unique.length) return [];
    const rows = (await db
      .select({ id: table.id })
      .from(table)
      .where(
        and(inArray(table.id, unique), table.deletedAt ? isNull(table.deletedAt) : undefined),
      )) as { id: string }[];
    const found = new Set(rows.map((r) => r.id));
    return unique.filter((id) => !found.has(id));
  }

  /* ----- quan hệ ----- */

  facts(productId: string, db: DbExecutor = this.db) {
    return db.select().from(productFacts).where(eq(productFacts.productId, productId));
  }

  async upsertFact(db: DbExecutor, values: typeof productFacts.$inferInsert) {
    const [row] = await db
      .insert(productFacts)
      .values(values)
      .onConflictDoUpdate({
        target: [productFacts.productId, productFacts.factType],
        set: {
          contentHtml: values.contentHtml,
          contentText: values.contentText,
          dataSourceId: values.dataSourceId ?? null,
          sourceUrl: values.sourceUrl ?? null,
          sourceAccessedAt: values.sourceAccessedAt ?? null,
          sourceNote: values.sourceNote ?? null,
          verificationStatus: 'PENDING',
          verifiedBy: null,
          verifiedAt: null,
          updatedBy: values.updatedBy ?? null,
        },
      })
      .returning();
    return row as typeof productFacts.$inferSelect;
  }

  async deleteFact(db: DbExecutor, productId: string, factType: FactType): Promise<boolean> {
    const rows = await db
      .delete(productFacts)
      .where(and(eq(productFacts.productId, productId), eq(productFacts.factType, factType)))
      .returning({ id: productFacts.id });
    return rows.length > 0;
  }

  ingredients(productId: string, db: DbExecutor = this.db) {
    return db
      .select()
      .from(productIngredients)
      .where(eq(productIngredients.productId, productId))
      .orderBy(asc(productIngredients.sortOrder));
  }

  diseases(productId: string, db: DbExecutor = this.db) {
    return db.select().from(productDiseases).where(eq(productDiseases.productId, productId));
  }

  categoryLinks(productId: string, db: DbExecutor = this.db) {
    return db
      .select({ link: productCategories, category: categories })
      .from(productCategories)
      .innerJoin(categories, eq(categories.id, productCategories.categoryId))
      .where(eq(productCategories.productId, productId))
      .orderBy(desc(productCategories.isPrimary), asc(categories.name));
  }

  images(productId: string, db: DbExecutor = this.db) {
    return db
      .select()
      .from(productImages)
      .where(eq(productImages.productId, productId))
      .orderBy(desc(productImages.isPrimary), asc(productImages.sortOrder));
  }

  references(productId: string, db: DbExecutor = this.db) {
    return db
      .select()
      .from(productReferences)
      .where(eq(productReferences.productId, productId))
      .orderBy(asc(productReferences.sortOrder));
  }

  /** Thay toàn bộ các dòng con của sản phẩm. */
  async replaceChildren<T extends PgTable & { productId: AnyColumn }>(
    db: DbExecutor,
    table: T,
    productId: string,
    rows: T['$inferInsert'][],
  ): Promise<void> {
    await db.delete(table).where(eq(table.productId, productId));
    if (rows.length) await db.insert(table).values(rows);
  }

  /** Lookups hiển thị cho trang chi tiết. */
  async refs(row: ProductRow) {
    const [dosageForm, route, country, manufacturer] = await Promise.all([
      row.dosageFormId
        ? this.db
            .select({ id: dosageForms.id, name: dosageForms.name })
            .from(dosageForms)
            .where(eq(dosageForms.id, row.dosageFormId))
        : [],
      row.administrationRouteId
        ? this.db
            .select({ id: administrationRoutes.id, name: administrationRoutes.name })
            .from(administrationRoutes)
            .where(eq(administrationRoutes.id, row.administrationRouteId))
        : [],
      row.originCountryCode
        ? this.db
            .select({ code: countries.code, name: countries.nameVi })
            .from(countries)
            .where(eq(countries.code, row.originCountryCode))
        : [],
      row.manufacturerId
        ? this.db
            .select({
              id: manufacturers.id,
              slug: manufacturers.slug,
              name: manufacturers.name,
              status: manufacturers.status,
              deletedAt: manufacturers.deletedAt,
              countryCode: manufacturers.countryCode,
              countryName: countries.nameVi,
            })
            .from(manufacturers)
            .leftJoin(countries, eq(countries.code, manufacturers.countryCode))
            .where(eq(manufacturers.id, row.manufacturerId))
        : [],
    ]);
    return {
      dosageForm: dosageForm[0],
      route: route[0],
      country: country[0],
      manufacturer: manufacturer[0],
    };
  }

  async nextCodeCandidate(): Promise<string> {
    const [row] = await this.db.select({ n: count() }).from(products);
    return `SP-${String((row?.n ?? 0) + 1).padStart(6, '0')}`;
  }
}
