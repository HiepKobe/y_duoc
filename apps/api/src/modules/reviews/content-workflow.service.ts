import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TransactionRollbackError } from 'drizzle-orm';
import {
  CONTENT_RESOURCE_BY_ENTITY,
  type ApproveReviewInput,
  type ContentEntity,
  type ContentStatus,
  type RejectReviewInput,
  type ReviewListQuery,
} from '@yduoc/shared';
import { AuditService } from '../../audit/audit.service.js';
import type { AuthUser } from '../../common/context/request-context.js';
import { requestContext } from '../../common/context/request-context.js';
import { Errors } from '../../common/errors/app-exception.js';
import { toPage } from '../../common/http/pagination.js';
import type { AppEnv } from '../../config/env.js';
import { InjectDb, type Db, type Tx } from '../../database/database.module.js';
import { ReviewsRepository, type RevisionRow } from './reviews.repository.js';
import {
  diffSnapshots,
  stripVolatile,
  type RevisionOp,
  type RevisionSnapshot,
  type WorkflowAdapter,
  type WorkflowState,
} from './workflow.types.js';

/** Cách áp dụng một chỉnh sửa tùy trạng thái nội dung (RBAC_DESIGN §5). */
export type EditMode = 'direct' | 'revision';

/** Kết quả một thao tác sửa: áp dụng ngay, hoặc thành revision chờ duyệt (HTTP 202). */
export type EditResult<T> =
  { kind: 'applied'; data: T } | { kind: 'pending'; revisionId: string; revisionNo: number };

/**
 * Quy trình duyệt nội dung: DRAFT → PENDING_REVIEW → PUBLISHED / REJECTED (RBAC_DESIGN §5).
 * - Sửa bản đã xuất bản → revision PENDING_REVIEW chứa các thao tác sửa; bản public giữ nguyên
 *   tới khi duyệt (WF-04). Mỗi nội dung có tối đa một revision chờ duyệt; sửa tiếp → cập nhật nó.
 * - Four-eyes: người đóng góp vào revision không được tự duyệt / từ chối (trừ ALLOW_SELF_REVIEW).
 */
@Injectable()
export class ContentWorkflowService {
  private readonly logger = new Logger(ContentWorkflowService.name);
  private readonly adapters = new Map<ContentEntity, WorkflowAdapter>();
  private readonly allowSelfReview: boolean;

  constructor(
    @InjectDb() private readonly db: Db,
    private readonly repo: ReviewsRepository,
    private readonly audit: AuditService,
    config: ConfigService<AppEnv, true>,
  ) {
    this.allowSelfReview = config.get('ALLOW_SELF_REVIEW', { infer: true });
  }

  register(adapter: WorkflowAdapter): void {
    this.adapters.set(adapter.entityType, adapter);
  }

  private adapter(entityType: ContentEntity): WorkflowAdapter {
    const adapter = this.adapters.get(entityType);
    if (!adapter) throw new Error(`Chưa đăng ký workflow cho ${entityType}`);
    return adapter;
  }

  private actor(): AuthUser {
    const user = requestContext.get().user;
    if (!user) throw Errors.unauthenticated();
    return user;
  }

  /* ---------------- Sửa nội dung ---------------- */

  /**
   * DRAFT / REJECTED: sửa trực tiếp. ARCHIVED: sửa trực tiếp và quay về DRAFT (phải duyệt lại).
   * PUBLISHED: tạo / cập nhật revision. PENDING_REVIEW: phải rút lại trước.
   */
  async editMode(entityType: ContentEntity, id: string, status: ContentStatus): Promise<EditMode> {
    switch (status) {
      case 'PUBLISHED':
        return 'revision';
      case 'PENDING_REVIEW':
        throw Errors.invalidTransition(
          'Nội dung đang chờ duyệt; rút lại yêu cầu duyệt trước khi sửa',
        );
      case 'ARCHIVED':
        if (await this.repo.findPending(entityType, id)) {
          throw Errors.invalidTransition(
            'Nội dung đang có bản sửa chờ duyệt; hãy duyệt hoặc rút lại bản sửa trước',
          );
        }
        return 'direct';
      default:
        return 'direct';
    }
  }

  /** Trạng thái sau khi sửa trực tiếp. */
  static statusAfterDirectEdit(status: ContentStatus): ContentStatus {
    return status === 'ARCHIVED' ? 'DRAFT' : status;
  }

  /** Ghi thao tác sửa vào revision chờ duyệt của nội dung đang xuất bản. */
  async proposeEdit<T>(
    entityType: ContentEntity,
    id: string,
    op: RevisionOp,
  ): Promise<EditResult<T>> {
    const adapter = this.adapter(entityType);
    const actor = this.actor();
    const revision = await this.db.transaction(async (tx) => {
      const state = await this.lockAlive(tx, adapter, id);
      if (state.status !== 'PUBLISHED') {
        throw Errors.invalidTransition('Trạng thái nội dung vừa thay đổi, vui lòng tải lại');
      }
      const pending = await this.repo.findPendingForUpdate(tx, entityType, id);
      const previous = pending?.snapshot as RevisionSnapshot | undefined;
      const ops = [...(previous?.ops ?? []), op];
      const current = stripVolatile(await adapter.snapshot(tx, id));
      const proposed = await this.preview(tx, adapter, id, ops);
      const snapshot: RevisionSnapshot = {
        ops,
        proposed,
        contributors: [...new Set([...(previous?.contributors ?? []), actor.id])],
        title: (proposed.name ?? proposed.title ?? state.title) as string,
      };
      const diff = diffSnapshots(current, proposed);
      const row = pending
        ? await this.repo.update(tx, pending.id, { snapshot, diff })
        : await this.repo.insert(tx, {
            entityType,
            entityId: id,
            revisionNo: await this.repo.nextRevisionNo(tx, entityType, id),
            snapshot,
            diff,
            status: 'PENDING_REVIEW',
            submittedBy: actor.id,
          });
      await this.audit.record(tx, {
        action: 'SUBMIT',
        resourceType: adapter.resource,
        resourceId: id,
        metadata: { revisionId: row.id, kind: 'EDIT', op: op.kind, changed: Object.keys(diff) },
      });
      return row;
    });
    return { kind: 'pending', revisionId: revision.id, revisionNo: revision.revisionNo };
  }

  /** Áp dụng thử các thao tác trong savepoint rồi rollback → snapshot đề xuất (kiểm tra luôn ràng buộc DB). */
  private async preview(
    tx: Tx,
    adapter: WorkflowAdapter,
    id: string,
    ops: RevisionOp[],
  ): Promise<Record<string, unknown>> {
    let proposed: Record<string, unknown> = {};
    try {
      await tx.transaction(async (sp) => {
        for (const op of ops) await adapter.applyOp(sp, id, op);
        proposed = stripVolatile(await adapter.snapshot(sp, id));
        sp.rollback();
      });
    } catch (err) {
      if (!(err instanceof TransactionRollbackError)) throw err;
    }
    return proposed;
  }

  /* ---------------- Gửi duyệt / rút lại ---------------- */

  async submit(entityType: ContentEntity, id: string) {
    const adapter = this.adapter(entityType);
    const actor = this.actor();
    return this.db.transaction(async (tx) => {
      const state = await this.lockAlive(tx, adapter, id);
      if (state.status !== 'DRAFT' && state.status !== 'REJECTED') {
        throw Errors.invalidTransition('Chỉ gửi duyệt được nội dung nháp hoặc bị từ chối');
      }
      const missing = await adapter.validateForSubmit(tx, id);
      if (missing.length) throw Errors.validation(missing, 'Chưa đủ thông tin để gửi duyệt');
      const proposed = stripVolatile(await adapter.snapshot(tx, id));
      const last = await this.repo.lastApproved(tx, entityType, id);
      const snapshot: RevisionSnapshot = {
        ops: [],
        proposed,
        contributors: [actor.id],
        title: state.title,
      };
      const row = await this.repo.insert(tx, {
        entityType,
        entityId: id,
        revisionNo: await this.repo.nextRevisionNo(tx, entityType, id),
        snapshot,
        diff: diffSnapshots(
          (last?.snapshot as RevisionSnapshot | undefined)?.proposed ?? null,
          proposed,
        ),
        status: 'PENDING_REVIEW',
        submittedBy: actor.id,
      });
      await adapter.setStatus(tx, id, 'PENDING_REVIEW');
      await this.audit.record(tx, {
        action: 'SUBMIT',
        resourceType: adapter.resource,
        resourceId: id,
        before: { status: state.status },
        after: { status: 'PENDING_REVIEW' },
        metadata: { revisionId: row.id, kind: 'PUBLISH' },
      });
      return { revisionId: row.id, revisionNo: row.revisionNo, status: 'PENDING_REVIEW' as const };
    });
  }

  /** Người gửi rút lại yêu cầu duyệt (RBAC_DESIGN §5: PENDING_REVIEW → DRAFT). */
  async withdraw(entityType: ContentEntity, id: string) {
    const adapter = this.adapter(entityType);
    const actor = this.actor();
    return this.db.transaction(async (tx) => {
      const state = await this.lockAlive(tx, adapter, id);
      const pending = await this.repo.findPendingForUpdate(tx, entityType, id);
      if (!pending) throw Errors.invalidTransition('Không có yêu cầu duyệt nào đang chờ');
      if (pending.submittedBy !== actor.id) {
        throw Errors.forbidden('Chỉ người gửi mới rút lại được yêu cầu duyệt');
      }
      await this.repo.update(tx, pending.id, { status: 'WITHDRAWN' });
      const status: ContentStatus = state.status === 'PENDING_REVIEW' ? 'DRAFT' : state.status;
      if (status !== state.status) await adapter.setStatus(tx, id, status);
      await this.audit.record(tx, {
        action: 'WITHDRAW',
        resourceType: adapter.resource,
        resourceId: id,
        before: { status: state.status },
        after: { status },
        metadata: { revisionId: pending.id },
      });
      return { revisionId: pending.id, status: 'WITHDRAWN' as const, entityStatus: status };
    });
  }

  /* ---------------- Duyệt / từ chối ---------------- */

  async approve(revisionId: string, input: ApproveReviewInput) {
    const actor = this.actor();
    const result = await this.db.transaction(async (tx) => {
      const { revision, adapter, state, snapshot } = await this.loadForReview(
        tx,
        revisionId,
        actor,
        ['verify', 'publish'],
      );
      if (
        state.status !== 'PENDING_REVIEW' &&
        state.status !== 'PUBLISHED' &&
        state.status !== 'ARCHIVED'
      ) {
        throw Errors.invalidTransition('Nội dung không ở trạng thái chờ duyệt');
      }
      for (const op of snapshot.ops) await adapter.applyOp(tx, state.id, op);

      const verification = input.verification ?? 'PENDING';
      if (verification === 'VERIFIED') {
        const fresh = await adapter.lockState(tx, state.id);
        if (!fresh?.hasSource) {
          throw Errors.validation(
            [
              {
                field: 'verification',
                code: 'source_required',
                message: 'Chỉ xác minh (VERIFIED) được nội dung có nguồn',
              },
            ],
            'Thiếu nguồn để xác minh',
          );
        }
      }
      const now = new Date();
      const entityStatus: ContentStatus =
        state.status === 'PENDING_REVIEW' ? 'PUBLISHED' : state.status;
      await adapter.publish(tx, state.id, {
        status: entityStatus,
        publishedAt: state.publishedAt ?? now,
        verificationStatus: verification,
        verifiedBy: verification === 'PENDING' ? null : actor.id,
        verifiedAt: verification === 'PENDING' ? null : now,
        revisionId,
      });
      await adapter.verifyChildren?.(tx, state.id, input, actor.id, now);
      await adapter.afterChange?.(tx, state.id);
      await this.repo.update(tx, revisionId, {
        status: 'APPROVED',
        reviewedBy: actor.id,
        reviewedAt: now,
        reviewNote: input.note ?? null,
      });
      await this.audit.record(tx, {
        action: 'APPROVE',
        resourceType: adapter.resource,
        resourceId: state.id,
        before: snapshot.ops.length ? diffBefore(revision) : { status: state.status },
        after: snapshot.ops.length ? diffAfter(revision) : { status: entityStatus },
        metadata: {
          revisionId,
          kind: snapshot.ops.length ? 'EDIT' : 'PUBLISH',
          verification,
          facts: input.facts,
          ingredients: input.ingredients,
          diseases: input.diseases,
          note: input.note,
        },
      });
      if (state.status !== entityStatus) {
        await this.audit.record(tx, {
          action: 'PUBLISH',
          resourceType: adapter.resource,
          resourceId: state.id,
          before: { status: state.status },
          after: { status: entityStatus },
          metadata: { revisionId },
        });
      }
      return { revisionId, status: 'APPROVED' as const, entityStatus };
    });
    return result;
  }

  async reject(revisionId: string, input: RejectReviewInput) {
    const actor = this.actor();
    return this.db.transaction(async (tx) => {
      const { adapter, state } = await this.loadForReview(tx, revisionId, actor, ['verify']);
      const entityStatus: ContentStatus =
        state.status === 'PENDING_REVIEW' ? 'REJECTED' : state.status;
      if (entityStatus !== state.status) await adapter.setStatus(tx, state.id, entityStatus);
      await this.repo.update(tx, revisionId, {
        status: 'REJECTED',
        reviewedBy: actor.id,
        reviewedAt: new Date(),
        reviewNote: input.note,
      });
      await this.audit.record(tx, {
        action: 'REJECT',
        resourceType: adapter.resource,
        resourceId: state.id,
        before: { status: state.status },
        after: { status: entityStatus },
        metadata: { revisionId, note: input.note },
      });
      return { revisionId, status: 'REJECTED' as const, entityStatus };
    });
  }

  /** Revision chờ duyệt + kiểm tra quyền theo loại nội dung + four-eyes. */
  private async loadForReview(
    tx: Tx,
    revisionId: string,
    actor: AuthUser,
    actions: ('verify' | 'publish')[],
  ) {
    const revision = await this.repo.findForUpdate(tx, revisionId);
    if (!revision) throw Errors.notFound('Yêu cầu duyệt');
    const adapter = this.adapter(revision.entityType);
    const resource = CONTENT_RESOURCE_BY_ENTITY[revision.entityType];
    if (!actions.every((a) => actor.permissions.has(`${resource}:${a}`))) {
      throw Errors.forbidden(
        `Cần quyền ${actions.map((a) => `${resource}:${a}`).join(' và ')} để thực hiện`,
      );
    }
    if (revision.status !== 'PENDING_REVIEW') {
      throw Errors.invalidTransition('Yêu cầu duyệt này đã được xử lý hoặc đã bị rút lại');
    }
    const snapshot = revision.snapshot as RevisionSnapshot;
    const contributors = new Set([
      ...snapshot.contributors,
      ...(revision.submittedBy ? [revision.submittedBy] : []),
    ]);
    if (contributors.has(actor.id) && !this.allowSelfReview) {
      throw Errors.forbidden('Không được tự duyệt nội dung do chính mình gửi hoặc chỉnh sửa');
    }
    const state = await this.lockAlive(tx, adapter, revision.entityId);
    return { revision, adapter, state, snapshot };
  }

  private async lockAlive(tx: Tx, adapter: WorkflowAdapter, id: string): Promise<WorkflowState> {
    const state = await adapter.lockState(tx, id);
    if (!state || state.deletedAt) throw Errors.notFound(adapter.label);
    return state;
  }

  /* ---------------- Hàng đợi ---------------- */

  /** EDITOR (không có quyền verify nào) chỉ thấy revision do chính mình gửi (RBAC_DESIGN §4 ¹). */
  private onlyOwn(actor: AuthUser): string | undefined {
    const canVerify = Object.values(CONTENT_RESOURCE_BY_ENTITY).some((r) =>
      actor.permissions.has(`${r}:verify`),
    );
    return canVerify ? undefined : actor.id;
  }

  async list(query: ReviewListQuery) {
    const { rows, total } = await this.repo.list(query, this.onlyOwn(this.actor()));
    return toPage(rows, total, query.page, query.pageSize);
  }

  async detail(id: string) {
    const actor = this.actor();
    const row = await this.repo.detail(id);
    const own = this.onlyOwn(actor);
    if (!row || (own && row.submittedBy?.id !== own)) throw Errors.notFound('Yêu cầu duyệt');
    const snapshot = row.snapshot as RevisionSnapshot;
    const { snapshot: _s, ...rest } = row;
    return {
      ...rest,
      proposed: snapshot.proposed,
      operations: snapshot.ops.map((o) => o.kind),
      contributors: snapshot.contributors,
    };
  }

  /** Revision đang chờ của một nội dung (hiển thị ở trang sửa admin). */
  async pendingOf(entityType: ContentEntity, id: string) {
    const row = await this.repo.findPending(entityType, id);
    if (!row) return null;
    const snapshot = row.snapshot as RevisionSnapshot;
    return {
      id: row.id,
      revisionNo: row.revisionNo,
      kind: snapshot.ops.length ? ('EDIT' as const) : ('PUBLISH' as const),
      submittedBy: row.submittedBy,
      submittedAt: row.submittedAt,
    };
  }
}

function diffBefore(revision: RevisionRow): Record<string, unknown> {
  const diff = (revision.diff ?? {}) as Record<string, { before: unknown }>;
  return Object.fromEntries(Object.entries(diff).map(([k, v]) => [k, v.before]));
}

function diffAfter(revision: RevisionRow): Record<string, unknown> {
  const diff = (revision.diff ?? {}) as Record<string, { after: unknown }>;
  return Object.fromEntries(Object.entries(diff).map(([k, v]) => [k, v.after]));
}
