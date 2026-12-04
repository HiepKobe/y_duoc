import { Injectable } from '@nestjs/common';
import { and, asc, count, desc, eq, isNotNull, isNull, ne, type SQL } from 'drizzle-orm';
import type { AdminContentListQuery, PublicAlphaListQuery } from '@yduoc/shared';
import {
  compact,
  deletedFilter,
  normContains,
  normStartsWith,
  publicVisible,
} from '../../common/db/query.js';
import { pageOffset } from '../../common/http/pagination.js';
import { InjectDb, type Db, type DbExecutor } from '../../database/database.module.js';
import { ingredients, productIngredients, products } from '../../database/schema/index.js';

export type IngredientRow = typeof ingredients.$inferSelect;

const SORT = {
  name: asc(ingredients.name),
  '-name': desc(ingredients.name),
  '-updatedAt': desc(ingredients.updatedAt),
  updatedAt: asc(ingredients.updatedAt),
  '-createdAt': desc(ingredients.createdAt),
} as const;

@Injectable()
export class IngredientsRepository {
  constructor(@InjectDb() private readonly db: Db) {}

  async adminList(query: AdminContentListQuery) {
    const where = and(
      ...compact<SQL>([
        deletedFilter(ingredients, query.includeDeleted),
        normContains(ingredients.searchNorm, query.q),
        query.status ? eq(ingredients.status, query.status) : undefined,
        query.verificationStatus
          ? eq(ingredients.verificationStatus, query.verificationStatus)
          : undefined,
        query.isSample !== undefined ? eq(ingredients.isSample, query.isSample) : undefined,
      ]),
    );
    const [rows, [total]] = await Promise.all([
      this.db
        .select()
        .from(ingredients)
        .where(where)
        .orderBy(SORT[query.sort], asc(ingredients.id))
        .limit(query.pageSize)
        .offset(pageOffset(query.page, query.pageSize)),
      this.db.select({ value: count() }).from(ingredients).where(where),
    ]);
    return { rows, total: total?.value ?? 0 };
  }

  async publicList(query: PublicAlphaListQuery, hideSample: boolean) {
    const where = and(
      publicVisible(ingredients, hideSample),
      normContains(ingredients.searchNorm, query.q),
      normStartsWith(ingredients.nameNorm, query.letter),
    );
    const [rows, [total]] = await Promise.all([
      this.db
        .select({
          id: ingredients.id,
          slug: ingredients.slug,
          name: ingredients.name,
          nameEn: ingredients.nameEn,
          otherNames: ingredients.otherNames,
          isSample: ingredients.isSample,
          verificationStatus: ingredients.verificationStatus,
        })
        .from(ingredients)
        .where(where)
        .orderBy(asc(ingredients.nameNorm), asc(ingredients.id))
        .limit(query.pageSize)
        .offset(pageOffset(query.page, query.pageSize)),
      this.db.select({ value: count() }).from(ingredients).where(where),
    ]);
    return { rows, total: total?.value ?? 0 };
  }

  async findById(id: string, opts: { includeDeleted?: boolean } = {}, db: DbExecutor = this.db) {
    const [row] = await db
      .select()
      .from(ingredients)
      .where(
        and(
          eq(ingredients.id, id),
          opts.includeDeleted ? undefined : isNull(ingredients.deletedAt),
        ),
      )
      .limit(1);
    return row;
  }

  async findPublicBySlug(slug: string, hideSample: boolean) {
    const [row] = await this.db
      .select()
      .from(ingredients)
      .where(and(eq(ingredients.slug, slug), publicVisible(ingredients, hideSample)))
      .limit(1);
    return row;
  }

  async slugExists(slug: string, exceptId?: string): Promise<boolean> {
    const [row] = await this.db
      .select({ id: ingredients.id })
      .from(ingredients)
      .where(
        and(
          eq(ingredients.slug, slug),
          isNull(ingredients.deletedAt),
          exceptId ? ne(ingredients.id, exceptId) : undefined,
        ),
      )
      .limit(1);
    return !!row;
  }

  async insert(db: DbExecutor, values: typeof ingredients.$inferInsert): Promise<IngredientRow> {
    const [row] = await db.insert(ingredients).values(values).returning();
    return row as IngredientRow;
  }

  async update(
    db: DbExecutor,
    id: string,
    values: Partial<typeof ingredients.$inferInsert>,
  ): Promise<IngredientRow> {
    const [row] = await db
      .update(ingredients)
      .set({ ...values, updatedAt: new Date() })
      .where(eq(ingredients.id, id))
      .returning();
    return row as IngredientRow;
  }

  async productUsage(id: string): Promise<number> {
    const [row] = await this.db
      .select({ n: count() })
      .from(productIngredients)
      .innerJoin(products, eq(products.id, productIngredients.productId))
      .where(and(eq(productIngredients.ingredientId, id), isNull(products.deletedAt)));
    return row?.n ?? 0;
  }

  async productIds(db: DbExecutor, id: string): Promise<string[]> {
    const rows = await db
      .select({ id: productIngredients.productId })
      .from(productIngredients)
      .where(and(eq(productIngredients.ingredientId, id), isNotNull(productIngredients.productId)));
    return rows.map((r) => r.id);
  }
}
