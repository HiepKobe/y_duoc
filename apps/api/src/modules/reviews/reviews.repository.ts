import { Injectable } from '@nestjs/common';
import { aliasedTable, and, count, desc, eq, max, sql, type SQL } from 'drizzle-orm';
import type { ContentEntity, ReviewListQuery } from '@yduoc/shared';
import { compact } from '../../common/db/query.js';
import { pageOffset } from '../../common/http/pagination.js';
import { InjectDb, type Db, type DbExecutor } from '../../database/database.module.js';
import { contentRevisions, users } from '../../database/schema/index.js';

export type RevisionRow = typeof contentRevisions.$inferSelect;

const submitter = aliasedTable(users, 'submitter');
const reviewer = aliasedTable(users, 'reviewer');

@Injectable()
export class ReviewsRepository {
  constructor(@InjectDb() private readonly db: Db) {}

  async findPendingForUpdate(db: DbExecutor, entityType: ContentEntity, entityId: string) {
    const [row] = await db
      .select()
      .from(contentRevisions)
      .where(
        and(
          eq(contentRevisions.entityType, entityType),
          eq(contentRevisions.entityId, entityId),
          eq(contentRevisions.status, 'PENDING_REVIEW'),
        ),
      )
      .for('update')
      .limit(1);
    return row;
  }

  async findPending(entityType: ContentEntity, entityId: string) {
    const [row] = await this.db
      .select({
        id: contentRevisions.id,
        revisionNo: contentRevisions.revisionNo,
        submittedBy: contentRevisions.submittedBy,
        submittedAt: contentRevisions.submittedAt,
        snapshot: contentRevisions.snapshot,
      })
      .from(contentRevisions)
      .where(
        and(
          eq(contentRevisions.entityType, entityType),
          eq(contentRevisions.entityId, entityId),
          eq(contentRevisions.status, 'PENDING_REVIEW'),
        ),
      )
      .limit(1);
    return row;
  }

  async findForUpdate(db: DbExecutor, id: string) {
    const [row] = await db
      .select()
      .from(contentRevisions)
      .where(eq(contentRevisions.id, id))
      .for('update')
      .limit(1);
    return row;
  }

  /** Snapshot của revision được duyệt gần nhất (để diff khi gửi duyệt lại). */
  async lastApproved(db: DbExecutor, entityType: ContentEntity, entityId: string) {
    const [row] = await db
      .select({ snapshot: contentRevisions.snapshot })
      .from(contentRevisions)
      .where(
        and(
          eq(contentRevisions.entityType, entityType),
          eq(contentRevisions.entityId, entityId),
          eq(contentRevisions.status, 'APPROVED'),
        ),
      )
      .orderBy(desc(contentRevisions.revisionNo))
      .limit(1);
    return row;
  }

  async nextRevisionNo(db: DbExecutor, entityType: ContentEntity, entityId: string) {
    const [row] = await db
      .select({ value: max(contentRevisions.revisionNo) })
      .from(contentRevisions)
      .where(
        and(eq(contentRevisions.entityType, entityType), eq(contentRevisions.entityId, entityId)),
      );
    return (row?.value ?? 0) + 1;
  }

  async insert(db: DbExecutor, values: typeof contentRevisions.$inferInsert) {
    const [row] = await db.insert(contentRevisions).values(values).returning();
    if (!row) throw new Error('Không tạo được revision');
    return row;
  }

  async update(db: DbExecutor, id: string, values: Partial<typeof contentRevisions.$inferInsert>) {
    const [row] = await db
      .update(contentRevisions)
      .set(values)
      .where(eq(contentRevisions.id, id))
      .returning();
    return row as RevisionRow;
  }

  private readonly listColumns = {
    id: contentRevisions.id,
    entityType: contentRevisions.entityType,
    entityId: contentRevisions.entityId,
    revisionNo: contentRevisions.revisionNo,
    status: contentRevisions.status,
    title: sql<string>`${contentRevisions.snapshot}->>'title'`,
    kind: sql<
      'PUBLISH' | 'EDIT'
    >`CASE WHEN jsonb_array_length(${contentRevisions.snapshot}->'ops') > 0 THEN 'EDIT' ELSE 'PUBLISH' END`,
    submittedAt: contentRevisions.submittedAt,
    submittedBy: { id: submitter.id, fullName: submitter.fullName },
    reviewedAt: contentRevisions.reviewedAt,
    reviewedBy: { id: reviewer.id, fullName: reviewer.fullName },
    reviewNote: contentRevisions.reviewNote,
  };

  async list(query: ReviewListQuery, onlySubmittedBy?: string) {
    const where = and(
      ...compact<SQL>([
        eq(contentRevisions.status, query.status),
        query.entityType ? eq(contentRevisions.entityType, query.entityType) : undefined,
        query.submittedBy ? eq(contentRevisions.submittedBy, query.submittedBy) : undefined,
        onlySubmittedBy ? eq(contentRevisions.submittedBy, onlySubmittedBy) : undefined,
      ]),
    );
    const [rows, [total]] = await Promise.all([
      this.db
        .select(this.listColumns)
        .from(contentRevisions)
        .leftJoin(submitter, eq(submitter.id, contentRevisions.submittedBy))
        .leftJoin(reviewer, eq(reviewer.id, contentRevisions.reviewedBy))
        .where(where)
        .orderBy(
          query.status === 'PENDING_REVIEW'
            ? contentRevisions.submittedAt
            : desc(contentRevisions.submittedAt),
        )
        .limit(query.pageSize)
        .offset(pageOffset(query.page, query.pageSize)),
      this.db.select({ value: count() }).from(contentRevisions).where(where),
    ]);
    return { rows, total: total?.value ?? 0 };
  }

  async detail(id: string) {
    const [row] = await this.db
      .select({
        ...this.listColumns,
        snapshot: contentRevisions.snapshot,
        diff: contentRevisions.diff,
      })
      .from(contentRevisions)
      .leftJoin(submitter, eq(submitter.id, contentRevisions.submittedBy))
      .leftJoin(reviewer, eq(reviewer.id, contentRevisions.reviewedBy))
      .where(eq(contentRevisions.id, id))
      .limit(1);
    return row;
  }
}
