import { and, eq, isNull, sql, type AnyColumn, type SQL } from 'drizzle-orm';
import { normalizeVi } from '@yduoc/shared';

/** Escape ký tự đặc biệt của LIKE. */
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (c) => `\\${c}`);
}

/** Điều kiện "chứa" trên cột đã chuẩn hóa (vi_normalize) với từ khóa người dùng. */
export function normContains(column: AnyColumn, q: string | undefined): SQL | undefined {
  const norm = q ? normalizeVi(q) : '';
  if (!norm) return undefined;
  return sql`${column} LIKE ${`%${escapeLike(norm)}%`}`;
}

/** Điều kiện "bắt đầu bằng" một chữ cái (danh sách A–Z). */
export function normStartsWith(column: AnyColumn, letter: string | undefined): SQL | undefined {
  if (!letter) return undefined;
  return sql`${column} LIKE ${`${escapeLike(letter.toLowerCase())}%`}`;
}

export interface SoftDeletable {
  deletedAt: AnyColumn;
}

/** Lọc bản ghi đã xóa mềm trừ khi includeDeleted. */
export function deletedFilter(table: SoftDeletable, includeDeleted?: boolean): SQL | undefined {
  return includeDeleted ? undefined : isNull(table.deletedAt);
}

export interface PublicContentTable extends SoftDeletable {
  status: AnyColumn;
  isSample: AnyColumn;
}

/** Điều kiện hiển thị public: PUBLISHED, chưa xóa mềm, (ẩn dữ liệu mẫu nếu HIDE_SAMPLE_DATA). */
export function publicVisible(table: PublicContentTable, hideSample: boolean): SQL {
  return and(
    eq(table.status, 'PUBLISHED'),
    isNull(table.deletedAt),
    hideSample ? eq(table.isSample, false) : undefined,
  ) as SQL;
}

export function compact<T>(items: (T | undefined | null | false)[]): T[] {
  return items.filter((i): i is T => Boolean(i));
}

/** Khóa một dòng theo id trong transaction (SELECT … FOR UPDATE). */
export async function lockRow(
  tx: { execute: (query: SQL) => Promise<unknown> },
  table: { id: AnyColumn },
  id: string,
): Promise<void> {
  await tx.execute(sql`SELECT 1 FROM ${table} WHERE ${table.id} = ${id} FOR UPDATE`);
}
