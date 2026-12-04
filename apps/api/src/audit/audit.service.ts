import { Injectable } from '@nestjs/common';
import { and, count, desc, eq, gte, lte, type SQL } from 'drizzle-orm';
import type { AuditLogQuery, Paginated } from '@yduoc/shared';
import { requestContext } from '../common/context/request-context.js';
import { pageOffset, toPage } from '../common/http/pagination.js';
import { InjectDb, type Db, type DbExecutor } from '../database/database.module.js';
import { auditLogs } from '../database/schema/index.js';

export interface AuditEntry {
  action: string;
  resourceType: string;
  resourceId?: string | null;
  before?: unknown;
  after?: unknown;
  metadata?: Record<string, unknown>;
  /** Ghi đè actor khi request chưa có user (đăng nhập, đặt lại mật khẩu…). */
  actor?: { id: string | null; email: string | null };
}

const SENSITIVE_KEYS = new Set([
  'password',
  'passwordHash',
  'token',
  'tokenHash',
  'refreshToken',
  'accessToken',
  'currentPassword',
  'newPassword',
  'tokenVersion',
]);

/** Loại bỏ trường nhạy cảm trước khi ghi before/after (RBAC_DESIGN §6). */
export function redactAudit(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redactAudit);
  if (value instanceof Date) return value.toISOString();
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [
        k,
        SENSITIVE_KEYS.has(k) ? '[REDACTED]' : redactAudit(v),
      ]),
    );
  }
  return value;
}

/** Chỉ giữ các field thay đổi giữa before và after (UPDATE). */
export function diffFields(
  before: Record<string, unknown>,
  after: Record<string, unknown>,
): { before: Record<string, unknown>; after: Record<string, unknown> } {
  const b: Record<string, unknown> = {};
  const a: Record<string, unknown> = {};
  for (const key of Object.keys(after)) {
    if (key === 'updatedAt') continue;
    const prev = before[key];
    const next = after[key];
    if (JSON.stringify(prev) !== JSON.stringify(next)) {
      b[key] = prev;
      a[key] = next;
    }
  }
  return { before: b, after: a };
}

export type AuditLogRow = typeof auditLogs.$inferSelect;

@Injectable()
export class AuditService {
  constructor(@InjectDb() private readonly db: Db) {}

  /** Ghi audit trong transaction đang mở (`tx`) để thất bại thì rollback cùng thay đổi. */
  async record(tx: DbExecutor, entry: AuditEntry): Promise<void> {
    const ctx = requestContext.get();
    await tx.insert(auditLogs).values({
      actorId: entry.actor ? entry.actor.id : (ctx.user?.id ?? null),
      actorEmail: entry.actor ? entry.actor.email : (ctx.user?.email ?? null),
      action: entry.action,
      resourceType: entry.resourceType,
      resourceId: entry.resourceId ?? null,
      before: entry.before === undefined ? null : redactAudit(entry.before),
      after: entry.after === undefined ? null : redactAudit(entry.after),
      metadata: entry.metadata ?? null,
      ip: ctx.ip ?? null,
      userAgent: ctx.userAgent ?? null,
      requestId: ctx.requestId ?? null,
    });
  }

  async list(query: AuditLogQuery): Promise<Paginated<AuditLogRow>> {
    const conditions: SQL[] = [];
    if (query.actorId) conditions.push(eq(auditLogs.actorId, query.actorId));
    if (query.action) conditions.push(eq(auditLogs.action, query.action));
    if (query.resourceType) conditions.push(eq(auditLogs.resourceType, query.resourceType));
    if (query.resourceId) conditions.push(eq(auditLogs.resourceId, query.resourceId));
    if (query.from) conditions.push(gte(auditLogs.createdAt, new Date(query.from)));
    if (query.to) conditions.push(lte(auditLogs.createdAt, new Date(query.to)));
    const where = conditions.length ? and(...conditions) : undefined;

    const [rows, [total]] = await Promise.all([
      this.db
        .select()
        .from(auditLogs)
        .where(where)
        .orderBy(desc(auditLogs.createdAt), desc(auditLogs.id))
        .limit(query.pageSize)
        .offset(pageOffset(query.page, query.pageSize)),
      this.db.select({ value: count() }).from(auditLogs).where(where),
    ]);
    return toPage(rows, total?.value ?? 0, query.page, query.pageSize);
  }
}
