import { randomBytes } from 'node:crypto';
import { slugifyVi } from '@yduoc/shared';
import { Errors } from '../errors/app-exception.js';

/**
 * Sinh slug duy nhất: `base`, `base-2`, `base-3`… (API_DOCUMENTATION §9.1).
 * `exists` kiểm tra trùng (bỏ qua chính bản ghi đang sửa).
 */
export async function uniqueSlug(
  source: string,
  exists: (slug: string) => Promise<boolean>,
  maxLength = 200,
): Promise<string> {
  const base = slugifyVi(source, maxLength - 8) || 'muc';
  if (!(await exists(base))) return base;
  for (let i = 2; i <= 50; i++) {
    const candidate = `${base}-${i}`;
    if (!(await exists(candidate))) return candidate;
  }
  return `${base}-${randomBytes(3).toString('hex')}`;
}

/** Slug do người dùng nhập: phải chưa được dùng. */
export async function assertSlugAvailable(
  slug: string,
  exists: (slug: string) => Promise<boolean>,
): Promise<void> {
  if (await exists(slug)) {
    throw Errors.conflict('Slug đã được sử dụng', [
      { field: 'slug', code: 'duplicate', message: 'Slug đã tồn tại' },
    ]);
  }
}
