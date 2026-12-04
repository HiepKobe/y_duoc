import { sql } from 'drizzle-orm';
import {
  boolean,
  char,
  check,
  date,
  index,
  integer,
  pgTable,
  smallint,
  text,
  uniqueIndex,
  uuid,
  varchar,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import {
  actorColumns,
  contentStatusEnum,
  dataSourceTypeEnum,
  idColumn,
  normColumn,
  notDeleted,
  provenanceChecks,
  provenanceColumns,
  recordStatusEnum,
  sampleNameCheck,
  timestamps,
  tzColumn,
} from './columns.js';
import { mediaFiles } from './system.js';
import { users } from './users.js';

const usersId = (): AnyPgColumn => users.id;
const dataSourcesId = (): AnyPgColumn => dataSources.id;

/** Ký tự đã chuẩn hóa dùng chung cho cột name_norm. */
const nameNorm = () => normColumn('name_norm', sql`vi_normalize("name")`);

export const countries = pgTable('countries', {
  code: char('code', { length: 2 }).primaryKey(),
  nameVi: varchar('name_vi', { length: 100 }).notNull(),
  nameEn: varchar('name_en', { length: 100 }).notNull(),
});

const lookupTable = (name: string) =>
  pgTable(
    name,
    {
      id: idColumn(),
      name: varchar('name', { length: 100 }).notNull(),
      slug: varchar('slug', { length: 120 }).notNull(),
      sortOrder: integer('sort_order').notNull().default(0),
      status: recordStatusEnum('status').notNull().default('ACTIVE'),
      ...timestamps(),
    },
    (t) => [
      uniqueIndex(`${name}_name_uq`)
        .on(t.name)
        .where(sql`deleted_at IS NULL`),
      uniqueIndex(`${name}_slug_uq`)
        .on(t.slug)
        .where(sql`deleted_at IS NULL`),
    ],
  );

export const dosageForms = lookupTable('dosage_forms');
export const administrationRoutes = lookupTable('administration_routes');

export const dataSources = pgTable(
  'data_sources',
  {
    id: idColumn(),
    name: varchar('name', { length: 200 }).notNull(),
    organization: varchar('organization', { length: 200 }),
    url: varchar('url', { length: 500 }),
    sourceType: dataSourceTypeEnum('source_type').notNull(),
    description: text('description'),
    legalNote: text('legal_note'),
    lastUpdatedAt: date('last_updated_at', { mode: 'string' }),
    status: recordStatusEnum('status').notNull().default('ACTIVE'),
    isSample: boolean('is_sample').notNull().default(false),
    ...timestamps(),
    ...actorColumns(usersId),
  },
  (t) => [
    uniqueIndex('data_sources_name_uq').on(t.name).where(notDeleted),
    sampleNameCheck('data_sources', t.isSample, t.name),
  ],
);

export const categories = pgTable(
  'categories',
  {
    id: idColumn(),
    parentId: uuid('parent_id').references((): AnyPgColumn => categories.id, {
      onDelete: 'restrict',
    }),
    name: varchar('name', { length: 150 }).notNull(),
    nameNorm: nameNorm(),
    slug: varchar('slug', { length: 180 }).notNull(),
    description: text('description'),
    imageMediaId: uuid('image_media_id').references((): AnyPgColumn => mediaFiles.id, {
      onDelete: 'set null',
    }),
    sortOrder: integer('sort_order').notNull().default(0),
    /** Materialized path các id: /<root>/<child>/ */
    path: text('path').notNull(),
    depth: smallint('depth').notNull(),
    status: recordStatusEnum('status').notNull().default('ACTIVE'),
    isSample: boolean('is_sample').notNull().default(false),
    ...timestamps(),
    ...actorColumns(usersId),
  },
  (t) => [
    uniqueIndex('categories_slug_uq').on(t.slug).where(notDeleted),
    index('categories_parent_sort_idx').on(t.parentId, t.sortOrder),
    index('categories_path_idx').on(t.path.op('text_pattern_ops')),
    index('categories_name_trgm_idx').using('gin', t.nameNorm.op('gin_trgm_ops')),
    check('categories_not_self_parent_ck', sql`${t.parentId} IS NULL OR ${t.parentId} <> ${t.id}`),
    check('categories_depth_ck', sql`${t.depth} BETWEEN 1 AND 3`),
    sampleNameCheck('categories', t.isSample, t.name),
  ],
);

export const manufacturers = pgTable(
  'manufacturers',
  {
    id: idColumn(),
    name: varchar('name', { length: 200 }).notNull(),
    nameNorm: nameNorm(),
    slug: varchar('slug', { length: 220 }).notNull(),
    countryCode: char('country_code', { length: 2 }).references(() => countries.code),
    address: text('address'),
    website: varchar('website', { length: 255 }),
    description: text('description'),
    status: recordStatusEnum('status').notNull().default('ACTIVE'),
    isSample: boolean('is_sample').notNull().default(false),
    ...provenanceColumns(usersId, dataSourcesId),
    ...timestamps(),
    ...actorColumns(usersId),
  },
  (t) => [
    uniqueIndex('manufacturers_slug_uq').on(t.slug).where(notDeleted),
    index('manufacturers_name_trgm_idx').using('gin', t.nameNorm.op('gin_trgm_ops')),
    index('manufacturers_country_idx').on(t.countryCode),
    ...provenanceChecks('manufacturers', t),
    sampleNameCheck('manufacturers', t.isSample, t.name),
  ],
);

/** Bảng nội dung có quy trình duyệt: hoạt chất, bệnh lý. */
const searchNormExpr = sql`vi_normalize("name" || ' ' || immutable_array_to_string("other_names", ' '))`;

export const ingredients = pgTable(
  'ingredients',
  {
    id: idColumn(),
    name: varchar('name', { length: 200 }).notNull(),
    nameEn: varchar('name_en', { length: 200 }),
    otherNames: text('other_names')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    slug: varchar('slug', { length: 220 }).notNull(),
    atcCode: varchar('atc_code', { length: 10 }),
    descriptionHtml: text('description_html'),
    nameNorm: nameNorm(),
    searchNorm: normColumn(
      'search_norm',
      sql`vi_normalize("name" || ' ' || coalesce("name_en", '') || ' ' || immutable_array_to_string("other_names", ' '))`,
    ),
    status: contentStatusEnum('status').notNull().default('DRAFT'),
    publishedAt: tzColumn('published_at'),
    isSample: boolean('is_sample').notNull().default(false),
    ...provenanceColumns(usersId, dataSourcesId),
    ...timestamps(),
    ...actorColumns(usersId),
  },
  (t) => [
    uniqueIndex('ingredients_slug_uq').on(t.slug).where(notDeleted),
    index('ingredients_name_trgm_idx').using('gin', t.nameNorm.op('gin_trgm_ops')),
    index('ingredients_search_trgm_idx').using('gin', t.searchNorm.op('gin_trgm_ops')),
    index('ingredients_status_idx').on(t.status),
    ...provenanceChecks('ingredients', t),
    sampleNameCheck('ingredients', t.isSample, t.name),
  ],
);

export const diseases = pgTable(
  'diseases',
  {
    id: idColumn(),
    name: varchar('name', { length: 200 }).notNull(),
    otherNames: text('other_names')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    slug: varchar('slug', { length: 220 }).notNull(),
    icd10Code: varchar('icd10_code', { length: 10 }),
    summary: text('summary'),
    contentHtml: text('content_html'),
    nameNorm: nameNorm(),
    searchNorm: normColumn('search_norm', searchNormExpr),
    status: contentStatusEnum('status').notNull().default('DRAFT'),
    publishedAt: tzColumn('published_at'),
    isSample: boolean('is_sample').notNull().default(false),
    ...provenanceColumns(usersId, dataSourcesId),
    ...timestamps(),
    ...actorColumns(usersId),
  },
  (t) => [
    uniqueIndex('diseases_slug_uq').on(t.slug).where(notDeleted),
    index('diseases_name_trgm_idx').using('gin', t.nameNorm.op('gin_trgm_ops')),
    index('diseases_search_trgm_idx').using('gin', t.searchNorm.op('gin_trgm_ops')),
    index('diseases_status_idx').on(t.status),
    ...provenanceChecks('diseases', t),
    sampleNameCheck('diseases', t.isSample, t.name),
  ],
);
