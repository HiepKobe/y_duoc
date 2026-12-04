import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  uniqueIndex,
  uuid,
  varchar,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import {
  actorColumns,
  contentStatusEnum,
  idColumn,
  normColumn,
  notDeleted,
  recordStatusEnum,
  sampleNameCheck,
  timestamps,
  tzColumn,
  verificationStatusEnum,
} from './columns.js';
import { mediaFiles } from './system.js';
import { users } from './users.js';

const usersId = (): AnyPgColumn => users.id;

export const articleCategories = pgTable(
  'article_categories',
  {
    id: idColumn(),
    parentId: uuid('parent_id').references((): AnyPgColumn => articleCategories.id, {
      onDelete: 'restrict',
    }),
    name: varchar('name', { length: 150 }).notNull(),
    slug: varchar('slug', { length: 180 }).notNull(),
    description: text('description'),
    sortOrder: integer('sort_order').notNull().default(0),
    status: recordStatusEnum('status').notNull().default('ACTIVE'),
    isSample: boolean('is_sample').notNull().default(false),
    ...timestamps(),
    ...actorColumns(usersId),
  },
  (t) => [
    uniqueIndex('article_categories_slug_uq').on(t.slug).where(notDeleted),
    index('article_categories_parent_idx').on(t.parentId, t.sortOrder),
    check(
      'article_categories_not_self_parent_ck',
      sql`${t.parentId} IS NULL OR ${t.parentId} <> ${t.id}`,
    ),
    sampleNameCheck('article_categories', t.isSample, t.name),
  ],
);

export interface ArticleTocItem {
  id: string;
  text: string;
  level: 2 | 3;
}

export const articles = pgTable(
  'articles',
  {
    id: idColumn(),
    categoryId: uuid('category_id')
      .notNull()
      .references(() => articleCategories.id, { onDelete: 'restrict' }),
    title: varchar('title', { length: 255 }).notNull(),
    titleNorm: normColumn('title_norm', sql`vi_normalize("title")`),
    slug: varchar('slug', { length: 280 }).notNull(),
    excerpt: varchar('excerpt', { length: 500 }),
    contentHtml: text('content_html').notNull(),
    toc: jsonb('toc').$type<ArticleTocItem[]>(),
    coverMediaId: uuid('cover_media_id').references(() => mediaFiles.id, { onDelete: 'set null' }),
    authorId: uuid('author_id').references(usersId, { onDelete: 'set null' }),
    status: contentStatusEnum('status').notNull().default('DRAFT'),
    scheduledAt: tzColumn('scheduled_at'),
    publishedAt: tzColumn('published_at'),
    seoTitle: varchar('seo_title', { length: 70 }),
    seoDescription: varchar('seo_description', { length: 170 }),
    ogImageMediaId: uuid('og_image_media_id').references(() => mediaFiles.id, {
      onDelete: 'set null',
    }),
    verificationStatus: verificationStatusEnum('verification_status').notNull().default('PENDING'),
    verifiedBy: uuid('verified_by').references(usersId, { onDelete: 'set null' }),
    verifiedAt: tzColumn('verified_at'),
    viewCount: bigint('view_count', { mode: 'number' }).notNull().default(0),
    isSample: boolean('is_sample').notNull().default(false),
    ...timestamps(),
    ...actorColumns(usersId),
  },
  (t) => [
    uniqueIndex('articles_slug_uq').on(t.slug).where(notDeleted),
    index('articles_status_published_idx').on(t.status, t.publishedAt.desc()).where(notDeleted),
    index('articles_category_idx').on(t.categoryId),
    index('articles_title_trgm_idx').using('gin', t.titleNorm.op('gin_trgm_ops')),
    index('articles_scheduled_idx')
      .on(t.scheduledAt)
      .where(sql`scheduled_at IS NOT NULL`),
    check(
      'articles_verified_ck',
      sql`${t.verificationStatus} <> 'VERIFIED' OR (${t.verifiedBy} IS NOT NULL AND ${t.verifiedAt} IS NOT NULL)`,
    ),
    sampleNameCheck('articles', t.isSample, t.title),
  ],
);
