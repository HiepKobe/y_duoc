import { sql } from 'drizzle-orm';
import {
  bigint,
  char,
  check,
  date,
  index,
  inet,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  unique,
  uniqueIndex,
  uuid,
  varchar,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import {
  citext,
  contactStatusEnum,
  contentEntityEnum,
  createdAt,
  idColumn,
  importJobStatusEnum,
  revisionStatusEnum,
  slugEntityEnum,
  tzColumn,
} from './columns.js';
import { products } from './products.js';
import { users } from './users.js';

const usersId = (): AnyPgColumn => users.id;

export interface MediaVariant {
  key: string;
  width: number;
  height: number;
}

export const mediaFiles = pgTable(
  'media_files',
  {
    id: idColumn(),
    storageKey: varchar('storage_key', { length: 300 })
      .notNull()
      .unique('media_files_storage_key_uq'),
    variants: jsonb('variants').$type<Record<string, MediaVariant>>().notNull().default({}),
    mimeType: varchar('mime_type', { length: 50 }).notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    width: integer('width').notNull(),
    height: integer('height').notNull(),
    checksumSha256: char('checksum_sha256', { length: 64 }).notNull(),
    originalName: varchar('original_name', { length: 255 }),
    uploadedBy: uuid('uploaded_by').references(usersId, { onDelete: 'set null' }),
    createdAt: createdAt(),
    deletedAt: tzColumn('deleted_at'),
  },
  (t) => [index('media_files_checksum_idx').on(t.checksumSha256)],
);

export const contentRevisions = pgTable(
  'content_revisions',
  {
    id: idColumn(),
    entityType: contentEntityEnum('entity_type').notNull(),
    entityId: uuid('entity_id').notNull(),
    revisionNo: integer('revision_no').notNull(),
    snapshot: jsonb('snapshot').notNull(),
    diff: jsonb('diff'),
    status: revisionStatusEnum('status').notNull(),
    submittedBy: uuid('submitted_by').references(usersId, { onDelete: 'set null' }),
    submittedAt: tzColumn('submitted_at').notNull().defaultNow(),
    reviewedBy: uuid('reviewed_by').references(usersId, { onDelete: 'set null' }),
    reviewedAt: tzColumn('reviewed_at'),
    reviewNote: text('review_note'),
    createdAt: createdAt(),
  },
  (t) => [
    unique('content_revisions_entity_no_uq').on(t.entityType, t.entityId, t.revisionNo),
    uniqueIndex('content_revisions_one_pending_uq')
      .on(t.entityType, t.entityId)
      .where(sql`status = 'PENDING_REVIEW'`),
    index('content_revisions_status_idx').on(t.status, t.submittedAt),
    check(
      'content_revisions_reject_note_ck',
      sql`${t.status} <> 'REJECTED' OR ${t.reviewNote} IS NOT NULL`,
    ),
  ],
);

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    actorId: uuid('actor_id').references(usersId, { onDelete: 'set null' }),
    actorEmail: citext('actor_email'),
    action: varchar('action', { length: 50 }).notNull(),
    resourceType: varchar('resource_type', { length: 40 }).notNull(),
    resourceId: text('resource_id'),
    before: jsonb('before'),
    after: jsonb('after'),
    metadata: jsonb('metadata'),
    ip: inet('ip'),
    userAgent: varchar('user_agent', { length: 255 }),
    requestId: varchar('request_id', { length: 64 }),
    createdAt: createdAt(),
  },
  (t) => [
    index('audit_logs_created_idx').on(t.createdAt.desc()),
    index('audit_logs_actor_idx').on(t.actorId, t.createdAt.desc()),
    index('audit_logs_resource_idx').on(t.resourceType, t.resourceId, t.createdAt.desc()),
    index('audit_logs_action_idx').on(t.action, t.createdAt.desc()),
  ],
);

export const searchLogs = pgTable(
  'search_logs',
  {
    id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    queryNorm: varchar('query_norm', { length: 100 }).notNull(),
    resultCount: integer('result_count').notNull(),
    filters: jsonb('filters'),
    sort: varchar('sort', { length: 20 }),
    createdAt: createdAt(),
  },
  (t) => [
    index('search_logs_created_idx').on(t.createdAt),
    index('search_logs_query_idx').on(t.queryNorm, t.createdAt),
    index('search_logs_zero_idx')
      .on(t.createdAt)
      .where(sql`result_count = 0`),
  ],
);

export const pageViewDaily = pgTable(
  'page_view_daily',
  {
    entityType: varchar('entity_type', { length: 20 }).notNull(),
    entityId: uuid('entity_id').notNull(),
    viewDate: date('view_date', { mode: 'string' }).notNull(),
    views: integer('views').notNull().default(0),
  },
  (t) => [
    primaryKey({ columns: [t.entityType, t.entityId, t.viewDate] }),
    index('page_view_daily_date_idx').on(t.viewDate),
  ],
);

export const siteVisitDaily = pgTable('site_visit_daily', {
  viewDate: date('view_date', { mode: 'string' }).primaryKey(),
  pageViews: integer('page_views').notNull().default(0),
  uniqueVisitors: integer('unique_visitors').notNull().default(0),
});

export const slugRedirects = pgTable(
  'slug_redirects',
  {
    id: idColumn(),
    entityType: slugEntityEnum('entity_type').notNull(),
    oldSlug: varchar('old_slug', { length: 280 }).notNull(),
    entityId: uuid('entity_id').notNull(),
    createdAt: createdAt(),
  },
  (t) => [unique('slug_redirects_entity_slug_uq').on(t.entityType, t.oldSlug)],
);

export const contactMessages = pgTable(
  'contact_messages',
  {
    id: idColumn(),
    fullName: varchar('full_name', { length: 120 }).notNull(),
    email: citext('email').notNull(),
    phone: varchar('phone', { length: 20 }),
    subject: varchar('subject', { length: 200 }).notNull(),
    message: text('message').notNull(),
    status: contactStatusEnum('status').notNull().default('NEW'),
    ipHash: char('ip_hash', { length: 64 }),
    handledBy: uuid('handled_by').references(usersId, { onDelete: 'set null' }),
    handledAt: tzColumn('handled_at'),
    createdAt: createdAt(),
  },
  (t) => [
    index('contact_messages_status_idx').on(t.status, t.createdAt.desc()),
    check('contact_messages_length_ck', sql`char_length(${t.message}) <= 5000`),
  ],
);

export interface ImportRowError {
  row: number;
  field?: string;
  code: string;
  message: string;
}

export const importJobs = pgTable('import_jobs', {
  id: idColumn(),
  kind: varchar('kind', { length: 30 }).notNull(),
  originalName: varchar('original_name', { length: 255 }),
  status: importJobStatusEnum('status').notNull(),
  totalRows: integer('total_rows').notNull().default(0),
  validRows: integer('valid_rows').notNull().default(0),
  errorRows: integer('error_rows').notNull().default(0),
  errors: jsonb('errors').$type<ImportRowError[]>().notNull().default([]),
  preview: jsonb('preview'),
  createdBy: uuid('created_by').references(usersId, { onDelete: 'set null' }),
  createdAt: createdAt(),
  finishedAt: tzColumn('finished_at'),
});

export const favorites = pgTable(
  'favorites',
  {
    userId: uuid('user_id').notNull().references(usersId, { onDelete: 'cascade' }),
    productId: uuid('product_id')
      .notNull()
      .references((): AnyPgColumn => products.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.productId] }),
    index('favorites_product_idx').on(t.productId),
  ],
);
