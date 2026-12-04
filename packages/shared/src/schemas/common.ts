import { z } from 'zod';
import { SAMPLE_PREFIX } from '../enums.js';

/** Chuỗi tùy chọn: trim, '' → null. */
export const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Tối đa ${max} ký tự`)
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .optional();

export const requiredText = (min: number, max: number) =>
  z.string().trim().min(min, `Tối thiểu ${min} ký tự`).max(max, `Tối đa ${max} ký tự`);

export const uuidSchema = z.uuid('ID không hợp lệ');
export const optionalUuid = uuidSchema.nullable().optional();

export const slugSchema = z
  .string()
  .trim()
  .min(1)
  .max(200)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug chỉ gồm chữ thường không dấu, số và dấu gạch ngang');

export const httpUrlSchema = z
  .url({ protocol: /^https?$/, error: 'URL phải bắt đầu bằng http:// hoặc https://' })
  .max(500);

export const isoDateSchema = z.iso.date('Ngày phải có dạng YYYY-MM-DD');

export const countryCodeSchema = z
  .string()
  .trim()
  .regex(/^[A-Za-z]{2}$/, 'Mã quốc gia ISO 2 ký tự')
  .transform((v) => v.toUpperCase());

/** Query phân trang (public). */
export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(200).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
});
export type PaginationQuery = z.infer<typeof paginationQuerySchema>;

/** Query phân trang (admin) – pageSize tối đa 100. */
export const adminPaginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

/** Boolean trong query string: "true"/"false"/"1"/"0". */
export const queryBoolean = z
  .enum(['true', 'false', '1', '0'])
  .transform((v) => v === 'true' || v === '1');

/** Từ khóa lọc đơn giản trong danh sách. */
export const listSearchQuery = z.string().trim().max(100).optional();

/**
 * Bộ cột provenance (DATABASE_DESIGN §3.1) – phía nhập liệu.
 * `verificationStatus` không nhận từ client: chỉ quy trình duyệt (GĐ3) được đặt VERIFIED/REFERENCE.
 */
export const provenanceInputShape = {
  dataSourceId: optionalUuid,
  sourceUrl: httpUrlSchema.nullable().optional(),
  sourceAccessedAt: isoDateSchema.nullable().optional(),
  sourceNote: optionalText(500),
};

export interface ProvenanceInput {
  dataSourceId?: string | null | undefined;
  sourceUrl?: string | null | undefined;
  sourceAccessedAt?: string | null | undefined;
  sourceNote?: string | null | undefined;
}

export function checkProvenance(
  value: ProvenanceInput,
  ctx: z.RefinementCtx,
  path: PropertyKey[] = [],
): void {
  if (value.sourceUrl && !value.sourceAccessedAt) {
    ctx.addIssue({
      code: 'custom',
      path: [...path, 'sourceAccessedAt'],
      message: 'Có URL nguồn thì phải có ngày truy cập',
    });
  }
}

/** Dữ liệu mẫu phải có tiền tố [MẪU]; dữ liệu thật không được dùng tiền tố này. */
export function checkSampleName(
  value: { isSample?: boolean | undefined; name?: string | undefined },
  ctx: z.RefinementCtx,
  field = 'name',
): void {
  if (value.name === undefined || value.isSample === undefined) return;
  const hasPrefix = value.name.startsWith(SAMPLE_PREFIX);
  if (value.isSample && !hasPrefix) {
    ctx.addIssue({
      code: 'custom',
      path: [field],
      message: `Dữ liệu mẫu phải bắt đầu bằng "${SAMPLE_PREFIX}"`,
    });
  }
  if (!value.isSample && hasPrefix) {
    ctx.addIssue({
      code: 'custom',
      path: [field],
      message: `Chỉ dữ liệu mẫu mới dùng tiền tố "${SAMPLE_PREFIX}"`,
    });
  }
}
