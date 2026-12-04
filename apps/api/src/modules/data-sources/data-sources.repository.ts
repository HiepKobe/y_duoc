import { Injectable } from '@nestjs/common';
import { and, asc, count, desc, eq, isNull, ne, or, sql, type SQL } from 'drizzle-orm';
import type { AdminRecordListQuery } from '@yduoc/shared';
import { compact, deletedFilter, escapeLike } from '../../common/db/query.js';
import { pageOffset } from '../../common/http/pagination.js';
import { InjectDb, type Db, type DbExecutor } from '../../database/database.module.js';
import {
  dataSources,
  diseases,
  ingredients,
  manufacturers,
  productDiseases,
  productFacts,
  productIngredients,
  productReferences,
  products,
} from '../../database/schema/index.js';

export type DataSourceRow = typeof dataSources.$inferSelect;

const SORT = {
  name: asc(dataSources.name),
  '-name': desc(dataSources.name),
  '-updatedAt': desc(dataSources.updatedAt),
  '-createdAt': desc(dataSources.createdAt),
} as const;

@Injectable()
export class DataSourcesRepository {
  constructor(@InjectDb() private readonly db: Db) {}

  async list(query: AdminRecordListQuery): Promise<{ rows: DataSourceRow[]; total: number }> {
    const q = query.q ? `%${escapeLike(query.q)}%` : undefined;
    const where = and(
      ...compact<SQL>([
        deletedFilter(dataSources, query.includeDeleted),
        q
          ? or(sql`${dataSources.name} ILIKE ${q}`, sql`${dataSources.organization} ILIKE ${q}`)
          : undefined,
        query.status ? eq(dataSources.status, query.status) : undefined,
        query.isSample !== undefined ? eq(dataSources.isSample, query.isSample) : undefined,
      ]),
    );
    const [rows, [total]] = await Promise.all([
      this.db
        .select()
        .from(dataSources)
        .where(where)
        .orderBy(SORT[query.sort], asc(dataSources.id))
        .limit(query.pageSize)
        .offset(pageOffset(query.page, query.pageSize)),
      this.db.select({ value: count() }).from(dataSources).where(where),
    ]);
    return { rows, total: total?.value ?? 0 };
  }

  async findById(id: string, db: DbExecutor = this.db): Promise<DataSourceRow | undefined> {
    const [row] = await db
      .select()
      .from(dataSources)
      .where(and(eq(dataSources.id, id), isNull(dataSources.deletedAt)))
      .limit(1);
    return row;
  }

  async nameExists(name: string, exceptId?: string): Promise<boolean> {
    const [row] = await this.db
      .select({ id: dataSources.id })
      .from(dataSources)
      .where(
        and(
          eq(dataSources.name, name),
          isNull(dataSources.deletedAt),
          exceptId ? ne(dataSources.id, exceptId) : undefined,
        ),
      )
      .limit(1);
    return !!row;
  }

  async insert(db: DbExecutor, values: typeof dataSources.$inferInsert): Promise<DataSourceRow> {
    const [row] = await db.insert(dataSources).values(values).returning();
    return row as DataSourceRow;
  }

  async update(
    db: DbExecutor,
    id: string,
    values: Partial<typeof dataSources.$inferInsert>,
  ): Promise<DataSourceRow> {
    const [row] = await db
      .update(dataSources)
      .set({ ...values, updatedAt: new Date() })
      .where(eq(dataSources.id, id))
      .returning();
    return row as DataSourceRow;
  }

  /** Số bản ghi đang trích dẫn nguồn (để chặn xóa – giữ toàn vẹn provenance). */
  async usageCount(id: string): Promise<number> {
    const tables = [
      products,
      productFacts,
      productIngredients,
      productDiseases,
      productReferences,
      ingredients,
      diseases,
      manufacturers,
    ];
    const counts = await Promise.all(
      tables.map(async (t) => {
        const [row] = await this.db.select({ n: count() }).from(t).where(eq(t.dataSourceId, id));
        return row?.n ?? 0;
      }),
    );
    return counts.reduce((a, b) => a + b, 0);
  }
}
