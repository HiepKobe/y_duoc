import { z } from 'zod';
import {
  CONTENT_STATUSES,
  DISEASE_RELATIONS,
  FACT_TYPES,
  PRESCRIPTION_TYPES,
  PRODUCT_TYPES,
  REGISTRATION_STATUSES,
  VERIFICATION_STATUSES,
} from '../enums.js';
import {
  adminPaginationQuerySchema,
  checkProvenance,
  checkSampleName,
  countryCodeSchema,
  httpUrlSchema,
  isoDateSchema,
  listSearchQuery,
  optionalText,
  optionalUuid,
  paginationQuerySchema,
  provenanceInputShape,
  queryBoolean,
  requiredText,
  slugSchema,
  uuidSchema,
} from './common.js';

const productBase = z.object({
  name: requiredText(2, 255),
  tradeName: optionalText(255),
  slug: slugSchema.optional(),
  code: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9][A-Za-z0-9._-]{1,49}$/, 'Mã sản phẩm 2–50 ký tự: chữ, số, . _ -')
    .optional(),
  productType: z.enum(PRODUCT_TYPES),
  prescriptionType: z.enum(PRESCRIPTION_TYPES).optional(),
  manufacturerId: optionalUuid,
  originCountryCode: countryCodeSchema.nullable().optional(),
  dosageFormId: optionalUuid,
  administrationRouteId: optionalUuid,
  packaging: optionalText(255),
  shortDescription: optionalText(500),
  registrationNumber: optionalText(50),
  registrationStatus: z.enum(REGISTRATION_STATUSES).optional(),
  registrationIssuedAt: isoDateSchema.nullable().optional(),
  registrationExpiresAt: isoDateSchema.nullable().optional(),
  seoTitle: optionalText(70),
  seoDescription: optionalText(170),
  isSample: z.boolean().optional(),
  categoryIds: z.array(uuidSchema).max(10).optional(),
  primaryCategoryId: optionalUuid,
  ...provenanceInputShape,
});

const productPartial = productBase.partial();
type ProductShape = z.infer<typeof productPartial>;

function checkProduct(v: ProductShape, ctx: z.RefinementCtx): void {
  checkProvenance(v, ctx);
  if (
    v.registrationIssuedAt &&
    v.registrationExpiresAt &&
    v.registrationExpiresAt < v.registrationIssuedAt
  ) {
    ctx.addIssue({
      code: 'custom',
      path: ['registrationExpiresAt'],
      message: 'Ngày hết hạn phải sau ngày cấp',
    });
  }
  if (v.primaryCategoryId && v.categoryIds && !v.categoryIds.includes(v.primaryCategoryId)) {
    ctx.addIssue({
      code: 'custom',
      path: ['primaryCategoryId'],
      message: 'Danh mục chính phải nằm trong danh sách danh mục',
    });
  }
  if (v.registrationNumber && !v.dataSourceId && !v.sourceUrl) {
    ctx.addIssue({
      code: 'custom',
      path: ['registrationNumber'],
      message: 'Số đăng ký lưu hành phải kèm nguồn (nguồn dữ liệu hoặc URL)',
    });
  }
}

export const createProductSchema = productBase.superRefine((v, ctx) => {
  checkSampleName(v, ctx);
  checkProduct(v, ctx);
});
export const updateProductSchema = productPartial.superRefine(checkProduct);
export type CreateProductInput = z.infer<typeof createProductSchema>;
export type UpdateProductInput = z.infer<typeof updateProductSchema>;

export const factTypeSchema = z.enum(FACT_TYPES);

export const productFactSchema = z
  .object({
    html: requiredText(1, 50_000),
    ...provenanceInputShape,
  })
  .superRefine((v, ctx) => {
    checkProvenance(v, ctx);
    if (!v.dataSourceId && !v.sourceUrl) {
      ctx.addIssue({
        code: 'custom',
        path: ['dataSourceId'],
        message: 'Thông tin y khoa phải có nguồn (chọn nguồn dữ liệu hoặc nhập URL)',
      });
    }
  });
export type ProductFactInput = z.infer<typeof productFactSchema>;

const ingredientRow = z
  .object({
    ingredientId: uuidSchema,
    strengthValue: z.number().positive().max(1e9).nullable().optional(),
    strengthUnit: optionalText(20),
    strengthBasis: optionalText(60),
    strengthText: optionalText(120),
    isActive: z.boolean().default(true),
    sortOrder: z.number().int().min(0).max(1000).optional(),
    ...provenanceInputShape,
  })
  .superRefine((v, ctx) => {
    checkProvenance(v, ctx);
    if (v.strengthValue != null && !v.strengthUnit) {
      ctx.addIssue({
        code: 'custom',
        path: ['strengthUnit'],
        message: 'Có hàm lượng thì phải có đơn vị',
      });
    }
    const hasStrength = v.strengthValue != null || !!v.strengthText;
    if (hasStrength && !v.dataSourceId && !v.sourceUrl) {
      ctx.addIssue({ code: 'custom', path: ['dataSourceId'], message: 'Hàm lượng phải kèm nguồn' });
    }
  });

export const productIngredientsSchema = z
  .array(ingredientRow)
  .max(30)
  .superRefine((rows, ctx) => {
    const seen = new Set<string>();
    rows.forEach((r, i) => {
      if (seen.has(r.ingredientId)) {
        ctx.addIssue({ code: 'custom', path: [i, 'ingredientId'], message: 'Hoạt chất bị trùng' });
      }
      seen.add(r.ingredientId);
    });
  });
export type ProductIngredientsInput = z.infer<typeof productIngredientsSchema>;

export const productDiseasesSchema = z
  .array(
    z
      .object({
        diseaseId: uuidSchema,
        relationType: z.enum(DISEASE_RELATIONS),
        ...provenanceInputShape,
      })
      .superRefine((v, ctx) => {
        checkProvenance(v, ctx);
        if (!v.dataSourceId && !v.sourceUrl) {
          ctx.addIssue({
            code: 'custom',
            path: ['dataSourceId'],
            message: 'Liên kết bệnh lý phải có nguồn',
          });
        }
      }),
  )
  .max(50)
  .superRefine((rows, ctx) => {
    const ids = rows.map((r) => r.diseaseId);
    if (new Set(ids).size !== ids.length)
      ctx.addIssue({ code: 'custom', message: 'Bệnh lý bị trùng' });
  });
export type ProductDiseasesInput = z.infer<typeof productDiseasesSchema>;

export const productCategoriesSchema = z
  .object({ categoryIds: z.array(uuidSchema).max(10), primaryCategoryId: uuidSchema.nullable() })
  .superRefine((v, ctx) => {
    if (v.primaryCategoryId && !v.categoryIds.includes(v.primaryCategoryId)) {
      ctx.addIssue({
        code: 'custom',
        path: ['primaryCategoryId'],
        message: 'Danh mục chính phải nằm trong danh sách',
      });
    }
    if (new Set(v.categoryIds).size !== v.categoryIds.length) {
      ctx.addIssue({ code: 'custom', path: ['categoryIds'], message: 'Danh mục bị trùng' });
    }
  });
export type ProductCategoriesInput = z.infer<typeof productCategoriesSchema>;

export const productImagesSchema = z
  .array(
    z.object({
      mediaId: uuidSchema,
      alt: optionalText(200),
      sortOrder: z.number().int().min(0).max(1000).optional(),
      isPrimary: z.boolean().default(false),
    }),
  )
  .max(20)
  .superRefine((rows, ctx) => {
    if (rows.filter((r) => r.isPrimary).length > 1) {
      ctx.addIssue({ code: 'custom', message: 'Chỉ được chọn một ảnh chính' });
    }
    const ids = rows.map((r) => r.mediaId);
    if (new Set(ids).size !== ids.length) ctx.addIssue({ code: 'custom', message: 'Ảnh bị trùng' });
  });
export type ProductImagesInput = z.infer<typeof productImagesSchema>;

export const productReferencesSchema = z
  .array(
    z
      .object({
        title: requiredText(2, 300),
        url: httpUrlSchema.nullable().optional(),
        publisher: optionalText(200),
        publishedOn: isoDateSchema.nullable().optional(),
        accessedAt: isoDateSchema.nullable().optional(),
        dataSourceId: optionalUuid,
      })
      .superRefine((v, ctx) => {
        if (v.url && !v.accessedAt) {
          ctx.addIssue({
            code: 'custom',
            path: ['accessedAt'],
            message: 'Có URL thì phải có ngày truy cập',
          });
        }
      }),
  )
  .max(50);
export type ProductReferencesInput = z.infer<typeof productReferencesSchema>;

export const adminProductListQuerySchema = adminPaginationQuerySchema.extend({
  q: listSearchQuery,
  status: z.enum(CONTENT_STATUSES).optional(),
  verificationStatus: z.enum(VERIFICATION_STATUSES).optional(),
  type: z.enum(PRODUCT_TYPES).optional(),
  categoryId: uuidSchema.optional(),
  manufacturerId: uuidSchema.optional(),
  isSample: queryBoolean.optional(),
  includeDeleted: queryBoolean.optional(),
  sort: z
    .enum(['-updatedAt', 'updatedAt', 'name', '-name', '-createdAt', 'code'])
    .default('-updatedAt'),
});
export type AdminProductListQuery = z.infer<typeof adminProductListQuerySchema>;

export const publicProductListQuerySchema = paginationQuerySchema.extend({
  sort: z.enum(['name', '-updatedAt', '-views']).default('name'),
});
export type PublicProductListQuery = z.infer<typeof publicProductListQuerySchema>;
