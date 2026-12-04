import { z } from 'zod';
import { RECORD_STATUSES } from '../enums.js';
import {
  checkSampleName,
  optionalText,
  optionalUuid,
  paginationQuerySchema,
  requiredText,
  slugSchema,
  uuidSchema,
} from './common.js';

const articleCategoryBase = z.object({
  parentId: optionalUuid,
  name: requiredText(2, 150),
  slug: slugSchema.optional(),
  description: optionalText(2000),
  sortOrder: z.number().int().min(0).max(100_000).optional(),
  status: z.enum(RECORD_STATUSES).optional(),
  isSample: z.boolean().optional(),
});
export const createArticleCategorySchema = articleCategoryBase.superRefine((v, ctx) => {
  checkSampleName(v, ctx);
});
export const updateArticleCategorySchema = articleCategoryBase.partial();
export type CreateArticleCategoryInput = z.infer<typeof createArticleCategorySchema>;
export type UpdateArticleCategoryInput = z.infer<typeof updateArticleCategorySchema>;

const articleBase = z.object({
  title: requiredText(5, 255),
  slug: slugSchema.optional(),
  categoryId: uuidSchema,
  excerpt: optionalText(500),
  contentHtml: requiredText(1, 200_000),
  coverMediaId: optionalUuid,
  seoTitle: optionalText(70),
  seoDescription: optionalText(170),
  ogImageMediaId: optionalUuid,
  isSample: z.boolean().optional(),
});
export const createArticleSchema = articleBase.superRefine((v, ctx) => {
  checkSampleName({ name: v.title, isSample: v.isSample }, ctx, 'title');
});
export const updateArticleSchema = articleBase.partial();
export type CreateArticleInput = z.infer<typeof createArticleSchema>;
export type UpdateArticleInput = z.infer<typeof updateArticleSchema>;

export const publicArticleListQuerySchema = paginationQuerySchema.extend({
  category: slugSchema.optional(),
  sort: z.enum(['-publishedAt', '-views']).default('-publishedAt'),
});
export type PublicArticleListQuery = z.infer<typeof publicArticleListQuerySchema>;
