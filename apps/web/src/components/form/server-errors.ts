import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import { ApiError } from '@/lib/api-client';

/**
 * Gắn lỗi validate từ API (details[].field) vào ô tương ứng.
 * Trả về thông báo chung để hiển thị ở đầu form (hoặc null nếu đã gắn hết vào ô).
 */
export function applyServerErrors<T extends FieldValues>(
  err: unknown,
  setError: UseFormSetError<T>,
  fields: readonly Path<T>[],
): string {
  if (!(err instanceof ApiError)) return 'Đã có lỗi xảy ra, vui lòng thử lại sau';
  let attached = false;
  for (const detail of err.details) {
    const field = fields.find((f) => f === detail.field);
    if (field) {
      setError(field, { type: 'server', message: detail.message }, { shouldFocus: !attached });
      attached = true;
    }
  }
  if (err.code === 'TOO_MANY_LOGIN_ATTEMPTS' || err.code === 'RATE_LIMITED') return err.message;
  return attached && err.code === 'VALIDATION_ERROR'
    ? 'Vui lòng kiểm tra lại các ô được đánh dấu'
    : err.message;
}
