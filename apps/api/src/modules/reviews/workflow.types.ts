import type {
  ApiErrorDetail,
  ApproveReviewInput,
  ContentEntity,
  ContentResource,
  ContentStatus,
  VerificationStatus,
} from '@yduoc/shared';
import type { Tx } from '../../database/database.module.js';

/** Một thao tác sửa được ghi vào revision để áp dụng lại khi duyệt (ASSUMPTIONS P-31). */
export interface RevisionOp {
  kind: string;
  payload: unknown;
}

/** Nội dung lưu trong `content_revisions.snapshot`. */
export interface RevisionSnapshot {
  /** Rỗng: gửi duyệt lần đầu (DRAFT/REJECTED → PENDING_REVIEW). Có phần tử: bản sửa của nội dung đã xuất bản. */
  ops: RevisionOp[];
  /** Trạng thái nội dung sau khi áp dụng (để người duyệt xem). */
  proposed: Record<string, unknown>;
  /** Mọi người đã đóng góp vào revision – không ai trong số họ được tự duyệt (four-eyes). */
  contributors: string[];
  title: string;
}

export type RevisionDiff = Record<string, { before: unknown; after: unknown }>;

export interface WorkflowState {
  id: string;
  status: ContentStatus;
  publishedAt: Date | null;
  deletedAt: Date | null;
  title: string;
  /** Có nguồn (data source hoặc URL) – điều kiện để đặt VERIFIED. */
  hasSource: boolean;
}

export interface PublishPatch {
  status: ContentStatus;
  publishedAt: Date;
  verificationStatus: VerificationStatus;
  verifiedBy: string | null;
  verifiedAt: Date | null;
  revisionId: string;
}

/**
 * Mỗi loại nội dung (product, article, ingredient, disease) cài adapter này và tự đăng ký
 * với ContentWorkflowService (tránh phụ thuộc vòng giữa module duyệt và module domain).
 */
export interface WorkflowAdapter {
  readonly entityType: ContentEntity;
  readonly resource: ContentResource;
  readonly label: string;
  /** Đọc và khóa dòng (SELECT … FOR UPDATE). */
  lockState(tx: Tx, id: string): Promise<WorkflowState | undefined>;
  /** Bản chụp nội dung (không gồm cột trạng thái / thời gian hệ thống). */
  snapshot(tx: Tx, id: string): Promise<Record<string, unknown>>;
  /** Thiếu gì để được gửi duyệt / xuất bản. */
  validateForSubmit(tx: Tx, id: string): Promise<ApiErrorDetail[]>;
  /** Áp dụng một thao tác sửa (không kiểm tra trạng thái, không audit). */
  applyOp(tx: Tx, id: string, op: RevisionOp): Promise<void>;
  setStatus(tx: Tx, id: string, status: ContentStatus): Promise<void>;
  publish(tx: Tx, id: string, patch: PublishPatch): Promise<void>;
  /** Đặt trạng thái xác minh cho dữ liệu con (fact, hoạt chất, bệnh lý của sản phẩm). */
  verifyChildren?(
    tx: Tx,
    id: string,
    input: ApproveReviewInput,
    reviewerId: string,
    at: Date,
  ): Promise<void>;
  /** Sau khi nội dung đổi khi duyệt (ví dụ cập nhật chỉ mục tìm kiếm). */
  afterChange?(tx: Tx, id: string): Promise<void>;
}

/** Cột hệ thống bỏ khỏi snapshot / diff. */
export const VOLATILE_KEYS = new Set([
  'status',
  'publishedAt',
  'scheduledAt',
  'verificationStatus',
  'verifiedBy',
  'verifiedAt',
  'currentRevisionId',
  'createdAt',
  'updatedAt',
  'createdBy',
  'updatedBy',
  'deletedAt',
  'searchVector',
  'searchText',
  'nameNorm',
  'viewCount',
]);

function clean(value: unknown): unknown {
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(clean);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([k]) => !VOLATILE_KEYS.has(k))
        .map(([k, v]) => [k, clean(v)]),
    );
  }
  return value;
}

/** Bỏ cột hệ thống (đệ quy cả dữ liệu con), Date → ISO string. */
export function stripVolatile(row: Record<string, unknown>): Record<string, unknown> {
  return clean(row) as Record<string, unknown>;
}

/** Diff từng field cấp 1 giữa hai snapshot. */
export function diffSnapshots(
  before: Record<string, unknown> | null,
  after: Record<string, unknown>,
): RevisionDiff {
  const diff: RevisionDiff = {};
  const keys = new Set([...Object.keys(before ?? {}), ...Object.keys(after)]);
  for (const key of keys) {
    const b = before?.[key] ?? null;
    const a = after[key] ?? null;
    if (JSON.stringify(b) !== JSON.stringify(a)) diff[key] = { before: b, after: a };
  }
  return diff;
}
