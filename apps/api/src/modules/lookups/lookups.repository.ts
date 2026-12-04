import { Injectable } from '@nestjs/common';
import { and, asc, eq, isNull, ne, sql } from 'drizzle-orm';
import type { LookupKind } from '@yduoc/shared';
import { InjectDb, type Db, type DbExecutor } from '../../database/database.module.js';
import {
  administrationRoutes,
  countries,
  dosageForms,
  products,
} from '../../database/schema/index.js';

export const LOOKUP_TABLES = { 'dosage-forms': dosageForms, routes: administrationRoutes } as const;
export type LookupRow = typeof dosageForms.$inferSelect;

@Injectable()
export class LookupsRepository {
  constructor(@InjectDb() private readonly db: Db) {}

  table(kind: LookupKind) {
    return LOOKUP_TABLES[kind];
  }

  listActive(kind: LookupKind) {
    const t = this.table(kind);
    return this.db
      .select({ id: t.id, name: t.name, slug: t.slug })
      .from(t)
      .where(and(isNull(t.deletedAt), eq(t.status, 'ACTIVE')))
      .orderBy(asc(t.sortOrder), asc(t.name));
  }

  listAll(kind: LookupKind) {
    const t = this.table(kind);
    return this.db
      .select()
      .from(t)
      .where(isNull(t.deletedAt))
      .orderBy(asc(t.sortOrder), asc(t.name));
  }

  listCountries() {
    return this.db.select().from(countries).orderBy(asc(countries.nameVi));
  }

  async findById(
    kind: LookupKind,
    id: string,
    db: DbExecutor = this.db,
  ): Promise<LookupRow | undefined> {
    const t = this.table(kind);
    const [row] = await db
      .select()
      .from(t)
      .where(and(eq(t.id, id), isNull(t.deletedAt)))
      .limit(1);
    return row;
  }

  async slugExists(kind: LookupKind, slug: string, exceptId?: string): Promise<boolean> {
    const t = this.table(kind);
    const [row] = await this.db
      .select({ id: t.id })
      .from(t)
      .where(and(eq(t.slug, slug), isNull(t.deletedAt), exceptId ? ne(t.id, exceptId) : undefined))
      .limit(1);
    return !!row;
  }

  async insert(db: DbExecutor, kind: LookupKind, values: typeof dosageForms.$inferInsert) {
    const t = this.table(kind);
    const [row] = await db.insert(t).values(values).returning();
    return row as LookupRow;
  }

  async update(
    db: DbExecutor,
    kind: LookupKind,
    id: string,
    values: Partial<typeof dosageForms.$inferInsert>,
  ) {
    const t = this.table(kind);
    const [row] = await db
      .update(t)
      .set({ ...values, updatedAt: new Date() })
      .where(eq(t.id, id))
      .returning();
    return row as LookupRow;
  }

  /** Số sản phẩm (chưa xóa) đang dùng giá trị lookup. */
  async usageCount(kind: LookupKind, id: string): Promise<number> {
    const column = kind === 'dosage-forms' ? products.dosageFormId : products.administrationRouteId;
    const [row] = await this.db
      .select({ n: sql<number>`count(*)::int` })
      .from(products)
      .where(and(eq(column, id), isNull(products.deletedAt)));
    return row?.n ?? 0;
  }
}
