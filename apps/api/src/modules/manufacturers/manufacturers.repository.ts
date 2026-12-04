import { Injectable } from '@nestjs/common';
import { and, asc, count, desc, eq, isNull, ne, type SQL } from 'drizzle-orm';
import type { AdminRecordListQuery } from '@yduoc/shared';
import { compact, deletedFilter, normContains } from '../../common/db/query.js';
import { pageOffset } from '../../common/http/pagination.js';
import { InjectDb, type Db, type DbExecutor } from '../../database/database.module.js';
import { countries, manufacturers, products } from '../../database/schema/index.js';

export type ManufacturerRow = typeof manufacturers.$inferSelect;

const SORT = {
  name: asc(manufacturers.name),
  '-name': desc(manufacturers.name),
  '-updatedAt': desc(manufacturers.updatedAt),
  '-createdAt': desc(manufacturers.createdAt),
} as const;

@Injectable()
export class ManufacturersRepository {
  constructor(@InjectDb() private readonly db: Db) {}

  async list(query: AdminRecordListQuery) {
    const where = and(
      ...compact<SQL>([
        deletedFilter(manufacturers, query.includeDeleted),
        normContains(manufacturers.nameNorm, query.q),
        query.status ? eq(manufacturers.status, query.status) : undefined,
        query.isSample !== undefined ? eq(manufacturers.isSample, query.isSample) : undefined,
      ]),
    );
    const [rows, [total]] = await Promise.all([
      this.db
        .select()
        .from(manufacturers)
        .where(where)
        .orderBy(SORT[query.sort], asc(manufacturers.id))
        .limit(query.pageSize)
        .offset(pageOffset(query.page, query.pageSize)),
      this.db.select({ value: count() }).from(manufacturers).where(where),
    ]);
    return { rows, total: total?.value ?? 0 };
  }

  async findById(id: string, db: DbExecutor = this.db): Promise<ManufacturerRow | undefined> {
    const [row] = await db
      .select()
      .from(manufacturers)
      .where(and(eq(manufacturers.id, id), isNull(manufacturers.deletedAt)))
      .limit(1);
    return row;
  }

  async findPublicBySlug(slug: string, hideSample: boolean) {
    const [row] = await this.db
      .select({ manufacturer: manufacturers, countryName: countries.nameVi })
      .from(manufacturers)
      .leftJoin(countries, eq(countries.code, manufacturers.countryCode))
      .where(
        and(
          eq(manufacturers.slug, slug),
          isNull(manufacturers.deletedAt),
          eq(manufacturers.status, 'ACTIVE'),
          hideSample ? eq(manufacturers.isSample, false) : undefined,
        ),
      )
      .limit(1);
    return row;
  }

  async slugExists(slug: string, exceptId?: string): Promise<boolean> {
    const [row] = await this.db
      .select({ id: manufacturers.id })
      .from(manufacturers)
      .where(
        and(
          eq(manufacturers.slug, slug),
          isNull(manufacturers.deletedAt),
          exceptId ? ne(manufacturers.id, exceptId) : undefined,
        ),
      )
      .limit(1);
    return !!row;
  }

  async insert(
    db: DbExecutor,
    values: typeof manufacturers.$inferInsert,
  ): Promise<ManufacturerRow> {
    const [row] = await db.insert(manufacturers).values(values).returning();
    return row as ManufacturerRow;
  }

  async update(
    db: DbExecutor,
    id: string,
    values: Partial<typeof manufacturers.$inferInsert>,
  ): Promise<ManufacturerRow> {
    const [row] = await db
      .update(manufacturers)
      .set({ ...values, updatedAt: new Date() })
      .where(eq(manufacturers.id, id))
      .returning();
    return row as ManufacturerRow;
  }

  async productCount(id: string): Promise<number> {
    const [row] = await this.db
      .select({ n: count() })
      .from(products)
      .where(and(eq(products.manufacturerId, id), isNull(products.deletedAt)));
    return row?.n ?? 0;
  }

  /** id sản phẩm cần cập nhật product_search khi đổi tên nhà sản xuất. */
  async productIds(id: string, db: DbExecutor = this.db): Promise<string[]> {
    const rows = await db
      .select({ id: products.id })
      .from(products)
      .where(eq(products.manufacturerId, id));
    return rows.map((r) => r.id);
  }
}
