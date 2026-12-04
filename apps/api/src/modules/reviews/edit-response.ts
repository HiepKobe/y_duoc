import type { Response } from 'express';
import type { EditResult } from './content-workflow.service.js';

/**
 * Chuẩn hóa response của thao tác sửa: áp dụng ngay → 200 `{ data }`;
 * thành revision chờ duyệt (nội dung đã xuất bản) → 202 `{ data: { revisionId, … } }`.
 */
export function editResponse<T>(res: Response, result: EditResult<T>) {
  if (result.kind === 'applied') return { data: result.data };
  res.status(202);
  return {
    data: {
      revisionId: result.revisionId,
      revisionNo: result.revisionNo,
      status: 'PENDING_REVIEW' as const,
      message: 'Đã lưu bản sửa, chờ duyệt. Nội dung công khai giữ nguyên cho tới khi được duyệt.',
    },
  };
}
