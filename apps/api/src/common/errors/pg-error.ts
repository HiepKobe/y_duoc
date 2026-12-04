/** Lỗi PostgreSQL (driver pg), có thể bị Drizzle bọc trong `cause`. */
export interface PgErrorLike {
  code: string;
  constraint?: string;
  detail?: string;
  table?: string;
}

export function findPgError(err: unknown): PgErrorLike | undefined {
  let current: unknown = err;
  for (let depth = 0; depth < 5 && current; depth++) {
    if (
      typeof current === 'object' &&
      'code' in current &&
      typeof current.code === 'string' &&
      /^[0-9A-Z]{5}$/.test(current.code) &&
      ('severity' in current || 'routine' in current)
    ) {
      return current as PgErrorLike;
    }
    current = typeof current === 'object' && 'cause' in current ? current.cause : undefined;
  }
  return undefined;
}

/** Tên field thân thiện từ tên constraint/index (ví dụ products_slug_uq → slug). */
export function fieldFromConstraint(
  constraint: string | undefined,
  table: string | undefined,
): string | undefined {
  if (!constraint) return undefined;
  let name = constraint;
  if (table && name.startsWith(`${table}_`)) name = name.slice(table.length + 1);
  name = name.replace(/_(uq|ck|fk|idx|pkey|key)$/, '');
  return name.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());
}
