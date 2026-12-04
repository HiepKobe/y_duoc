import { z } from 'zod';
import {
  CONTENT_STATUSES,
  DATA_SOURCE_TYPES,
  RECORD_STATUSES,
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
  provenanceInputShape,
  queryBoolean,
  requiredText,
  slugSchema,
  uuidSchema,
} from './common.js';

/* ---------- Danh mục sản phẩm ---------- */
const categoryBase = z.object({
  parentId: optionalUuid,
  name: requiredText(2, 150),
  slug: slugSchema.optional(),
  description: optionalText(2000),
  imageMediaId: optionalUuid,
  sortOrder: z.number().int().min(0).max(100_000).optional(),
  status: z.enum(RECORD_STATUSES).optional(),
  isSample: z.boolean().optional(),
});
export const createCategorySchema = categoryBase.superRefine((v, ctx) => {
  checkSampleName(v, ctx);
});
export const updateCategorySchema = categoryBase.partial();
export type CreateCategoryInput = z.infer<typeof createCategorySchema>;
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;

export const reorderCategoriesSchema = z
  .array(
    z.object({
      id: uuidSchema,
      parentId: uuidSchema.nullable(),
      sortOrder: z.number().int().min(0),
    }),
  )
  .min(1)
  .max(500);
export type ReorderCategoriesInput = z.infer<typeof reorderCategoriesSchema>;

/* ---------- Nhà sản xuất ---------- */
const manufacturerBase = z.object({
  name: requiredText(2, 200),
  slug: slugSchema.optional(),
  countryCode: countryCodeSchema.nullable().optional(),
  address: optionalText(500),
  website: httpUrlSchema.nullable().optional(),
  description: optionalText(5000),
  status: z.enum(RECORD_STATUSES).optional(),
  isSample: z.boolean().optional(),
  ...provenanceInputShape,
});
export const createManufacturerSchema = manufacturerBase.superRefine((v, ctx) => {
  checkSampleName(v, ctx);
  checkProvenance(v, ctx);
});
export const updateManufacturerSchema = manufacturerBase.partial().superRefine((v, ctx) => {
  checkProvenance(v, ctx);
});
export type CreateManufacturerInput = z.infer<typeof createManufacturerSchema>;
export type UpdateManufacturerInput = z.infer<typeof updateManufacturerSchema>;

/* ---------- Nguồn dữ liệu ---------- */
const dataSourceBase = z.object({
  name: requiredText(2, 200),
  organization: optionalText(200),
  url: httpUrlSchema.nullable().optional(),
  sourceType: z.enum(DATA_SOURCE_TYPES),
  description: optionalText(5000),
  legalNote: optionalText(5000),
  lastUpdatedAt: isoDateSchema.nullable().optional(),
  status: z.enum(RECORD_STATUSES).optional(),
  isSample: z.boolean().optional(),
});
export const createDataSourceSchema = dataSourceBase.superRefine((v, ctx) => {
  checkSampleName(v, ctx);
});
export const updateDataSourceSchema = dataSourceBase.partial();
export type CreateDataSourceInput = z.infer<typeof createDataSourceSchema>;
export type UpdateDataSourceInput = z.infer<typeof updateDataSourceSchema>;

/* ---------- Lookup (dạng bào chế, đường dùng) ---------- */
export const LOOKUP_KINDS = ['dosage-forms', 'routes'] as const;
export type LookupKind = (typeof LOOKUP_KINDS)[number];
export const lookupKindSchema = z.enum(LOOKUP_KINDS);
const lookupBase = z.object({
  name: requiredText(2, 100),
  slug: slugSchema.optional(),
  sortOrder: z.number().int().min(0).max(100_000).optional(),
  status: z.enum(RECORD_STATUSES).optional(),
});
export const createLookupSchema = lookupBase;
export const updateLookupSchema = lookupBase.partial();
export type CreateLookupInput = z.infer<typeof createLookupSchema>;
export type UpdateLookupInput = z.infer<typeof updateLookupSchema>;

/* ---------- Hoạt chất & bệnh lý (nội dung có quy trình duyệt) ---------- */
const otherNamesSchema = z.array(requiredText(1, 200)).max(20).optional();

const ingredientBase = z.object({
  name: requiredText(2, 200),
  nameEn: optionalText(200),
  otherNames: otherNamesSchema,
  slug: slugSchema.optional(),
  atcCode: z
    .string()
    .trim()
    .regex(/^[A-Z]\d{2}[A-Z]{2}\d{2}$/, 'Mã ATC không hợp lệ (ví dụ N02BE01)')
    .nullable()
    .optional(),
  descriptionHtml: optionalText(50_000),
  isSample: z.boolean().optional(),
  ...provenanceInputShape,
});
export const createIngredientSchema = ingredientBase.superRefine((v, ctx) => {
  checkSampleName(v, ctx);
  checkProvenance(v, ctx);
});
export const updateIngredientSchema = ingredientBase.partial().superRefine((v, ctx) => {
  checkProvenance(v, ctx);
});
export type CreateIngredientInput = z.infer<typeof createIngredientSchema>;
export type UpdateIngredientInput = z.infer<typeof updateIngredientSchema>;

const diseaseBase = z.object({
  name: requiredText(2, 200),
  otherNames: otherNamesSchema,
  slug: slugSchema.optional(),
  icd10Code: z
    .string()
    .trim()
    .regex(/^[A-Z]\d{2}(\.\d{1,2})?$/, 'Mã ICD-10 không hợp lệ (ví dụ R50.9)')
    .nullable()
    .optional(),
  summary: optionalText(1000),
  contentHtml: optionalText(100_000),
  isSample: z.boolean().optional(),
  ...provenanceInputShape,
});
export const createDiseaseSchema = diseaseBase.superRefine((v, ctx) => {
  checkSampleName(v, ctx);
  checkProvenance(v, ctx);
});
export const updateDiseaseSchema = diseaseBase.partial().superRefine((v, ctx) => {
  checkProvenance(v, ctx);
});
export type CreateDiseaseInput = z.infer<typeof createDiseaseSchema>;
export type UpdateDiseaseInput = z.infer<typeof updateDiseaseSchema>;

/* ---------- Query danh sách admin dùng chung ---------- */
export const adminContentListQuerySchema = adminPaginationQuerySchema.extend({
  q: listSearchQuery,
  status: z.enum(CONTENT_STATUSES).optional(),
  verificationStatus: z.enum(VERIFICATION_STATUSES).optional(),
  isSample: queryBoolean.optional(),
  includeDeleted: queryBoolean.optional(),
  sort: z.enum(['-updatedAt', 'updatedAt', 'name', '-name', '-createdAt']).default('-updatedAt'),
});
export type AdminContentListQuery = z.infer<typeof adminContentListQuerySchema>;

export const adminRecordListQuerySchema = adminPaginationQuerySchema.extend({
  q: listSearchQuery,
  status: z.enum(RECORD_STATUSES).optional(),
  isSample: queryBoolean.optional(),
  includeDeleted: queryBoolean.optional(),
  sort: z.enum(['name', '-name', '-updatedAt', '-createdAt']).default('name'),
});
export type AdminRecordListQuery = z.infer<typeof adminRecordListQuerySchema>;

export const publicAlphaListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(200).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(24),
  q: listSearchQuery,
  letter: z
    .string()
    .regex(/^[A-Za-z]$/, 'Một chữ cái A–Z')
    .transform((v) => v.toLowerCase())
    .optional(),
});
export type PublicAlphaListQuery = z.infer<typeof publicAlphaListQuerySchema>;
