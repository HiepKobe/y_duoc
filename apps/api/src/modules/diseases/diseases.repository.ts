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
import { diseases, productDiseases, products } from '../../database/schema/index.js';

export type DiseaseRow = typeof diseases.$inferSelect;

const SORT = {
  name: asc(diseases.name),
  '-name': desc(diseases.name),
  '-updatedAt': desc(diseases.updatedAt),
  updatedAt: asc(diseases.updatedAt),
  '-createdAt': desc(diseases.createdAt),
} as const;

@Injectable()
export class DiseasesRepository {
  constructor(@InjectDb() private readonly db: Db) {}

  async adminList(query: AdminContentListQuery) {
    const where = and(
      ...compact<SQL>([
        deletedFilter(diseases, query.includeDeleted),
        normContains(diseases.searchNorm, query.q),
        query.status ? eq(diseases.status, query.status) : undefined,
        query.verificationStatus
          ? eq(diseases.verificationStatus, query.verificationStatus)
          : undefined,
        query.isSample !== undefined ? eq(diseases.isSample, query.isSample) : undefined,
      ]),
    );
    const [rows, [total]] = await Promise.all([
      this.db
        .select()
        .from(diseases)
        .where(where)
        .orderBy(SORT[query.sort], asc(diseases.id))
        .limit(query.pageSize)
        .offset(pageOffset(query.page, query.pageSize)),
      this.db.select({ value: count() }).from(diseases).where(where),
    ]);
    return { rows, total: total?.value ?? 0 };
  }

  async publicList(query: PublicAlphaListQuery, hideSample: boolean) {
    const where = and(
      publicVisible(diseases, hideSample),
      normContains(diseases.searchNorm, query.q),
      normStartsWith(diseases.nameNorm, query.letter),
    );
    const [rows, [total]] = await Promise.all([
      this.db
        .select({
          id: diseases.id,
          slug: diseases.slug,
          name: diseases.name,
          otherNames: diseases.otherNames,
          summary: diseases.summary,
          isSample: diseases.isSample,
          verificationStatus: diseases.verificationStatus,
        })
        .from(diseases)
        .where(where)
        .orderBy(asc(diseases.nameNorm), asc(diseases.id))
        .limit(query.pageSize)
        .offset(pageOffset(query.page, query.pageSize)),
      this.db.select({ value: count() }).from(diseases).where(where),
    ]);
    return { rows, total: total?.value ?? 0 };
  }

  async findById(id: string, opts: { includeDeleted?: boolean } = {}, db: DbExecutor = this.db) {
    const [row] = await db
      .select()
      .from(diseases)
      .where(and(eq(diseases.id, id), opts.includeDeleted ? undefined : isNull(diseases.deletedAt)))
      .limit(1);
    return row;
  }

  async findPublicBySlug(slug: string, hideSample: boolean) {
    const [row] = await this.db
      .select()
      .from(diseases)
      .where(and(eq(diseases.slug, slug), publicVisible(diseases, hideSample)))
      .limit(1);
    return row;
  }

  async slugExists(slug: string, exceptId?: string): Promise<boolean> {
    const [row] = await this.db
      .select({ id: diseases.id })
      .from(diseases)
      .where(
        and(
          eq(diseases.slug, slug),
          isNull(diseases.deletedAt),
          exceptId ? ne(diseases.id, exceptId) : undefined,
        ),
      )
      .limit(1);
    return !!row;
  }

  async insert(db: DbExecutor, values: typeof diseases.$inferInsert): Promise<DiseaseRow> {
    const [row] = await db.insert(diseases).values(values).returning();
    return row as DiseaseRow;
  }

  async update(
    db: DbExecutor,
    id: string,
    values: Partial<typeof diseases.$inferInsert>,
  ): Promise<DiseaseRow> {
    const [row] = await db
      .update(diseases)
      .set({ ...values, updatedAt: new Date() })
      .where(eq(diseases.id, id))
      .returning();
    return row as DiseaseRow;
  }

  async productUsage(id: string): Promise<number> {
    const [row] = await this.db
      .select({ n: count() })
      .from(productDiseases)
      .innerJoin(products, eq(products.id, productDiseases.productId))
      .where(and(eq(productDiseases.diseaseId, id), isNull(products.deletedAt)));
    return row?.n ?? 0;
  }

  async productIds(db: DbExecutor, id: string): Promise<string[]> {
    const rows = await db
      .select({ id: productDiseases.productId })
      .from(productDiseases)
      .where(and(eq(productDiseases.diseaseId, id), isNotNull(productDiseases.productId)));
    return rows.map((r) => r.id);
  }
}
