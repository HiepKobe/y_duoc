import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  char,
  check,
  date,
  index,
  integer,
  numeric,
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
  actorColumns,
  contentStatusEnum,
  createdAt,
  diseaseRelationEnum,
  factTypeEnum,
  idColumn,
  notDeleted,
  prescriptionTypeEnum,
  productTypeEnum,
  provenanceChecks,
  provenanceColumns,
  registrationStatusEnum,
  sampleNameCheck,
  timestamps,
  tsvector,
  tzColumn,
  updatedAt,
} from './columns.js';
import {
  administrationRoutes,
  categories,
  countries,
  dataSources,
  diseases,
  dosageForms,
  ingredients,
  manufacturers,
} from './catalog.js';
import { contentRevisions, mediaFiles } from './system.js';
import { users } from './users.js';

const usersId = (): AnyPgColumn => users.id;
const dataSourcesId = (): AnyPgColumn => dataSources.id;

export const products = pgTable(
  'products',
  {
    id: idColumn(),
    code: varchar('code', { length: 50 }).notNull(),
    name: varchar('name', { length: 255 }).notNull(),
    tradeName: varchar('trade_name', { length: 255 }),
    slug: varchar('slug', { length: 280 }).notNull(),
    productType: productTypeEnum('product_type').notNull(),
    prescriptionType: prescriptionTypeEnum('prescription_type').notNull().default('UNKNOWN'),
    manufacturerId: uuid('manufacturer_id').references(() => manufacturers.id, {
      onDelete: 'restrict',
    }),
    originCountryCode: char('origin_country_code', { length: 2 }).references(() => countries.code),
    dosageFormId: uuid('dosage_form_id').references(() => dosageForms.id, { onDelete: 'restrict' }),
    administrationRouteId: uuid('administration_route_id').references(
      () => administrationRoutes.id,
      {
        onDelete: 'restrict',
      },
    ),
    packaging: varchar('packaging', { length: 255 }),
    shortDescription: varchar('short_description', { length: 500 }),
    registrationNumber: varchar('registration_number', { length: 50 }),
    registrationStatus: registrationStatusEnum('registration_status').notNull().default('UNKNOWN'),
    registrationIssuedAt: date('registration_issued_at', { mode: 'string' }),
    registrationExpiresAt: date('registration_expires_at', { mode: 'string' }),
    status: contentStatusEnum('status').notNull().default('DRAFT'),
    publishedAt: tzColumn('published_at'),
    currentRevisionId: uuid('current_revision_id').references(
      (): AnyPgColumn => contentRevisions.id,
      {
        onDelete: 'set null',
      },
    ),
    viewCount: bigint('view_count', { mode: 'number' }).notNull().default(0),
    isSample: boolean('is_sample').notNull().default(false),
    seoTitle: varchar('seo_title', { length: 70 }),
    seoDescription: varchar('seo_description', { length: 170 }),
    ...provenanceColumns(usersId, dataSourcesId),
    ...timestamps(),
    ...actorColumns(usersId),
  },
  (t) => [
    uniqueIndex('products_code_uq').on(t.code).where(notDeleted),
    uniqueIndex('products_slug_uq').on(t.slug).where(notDeleted),
    uniqueIndex('products_registration_number_uq')
      .on(t.registrationNumber)
      .where(sql`registration_number IS NOT NULL AND deleted_at IS NULL`),
    index('products_status_published_idx').on(t.status, t.publishedAt.desc()).where(notDeleted),
    index('products_manufacturer_idx').on(t.manufacturerId),
    index('products_type_idx').on(t.productType),
    index('products_prescription_idx').on(t.prescriptionType),
    index('products_dosage_form_idx').on(t.dosageFormId),
    index('products_route_idx').on(t.administrationRouteId),
    index('products_origin_idx').on(t.originCountryCode),
    index('products_registration_status_idx').on(t.registrationStatus),
    index('products_view_count_idx').on(t.viewCount.desc()),
    index('products_updated_at_idx').on(t.updatedAt.desc()),
    check(
      'products_registration_dates_ck',
      sql`${t.registrationExpiresAt} IS NULL OR ${t.registrationIssuedAt} IS NULL OR ${t.registrationExpiresAt} >= ${t.registrationIssuedAt}`,
    ),
    ...provenanceChecks('products', t),
    sampleNameCheck('products', t.isSample, t.name),
  ],
);

export const productCategories = pgTable(
  'product_categories',
  {
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    categoryId: uuid('category_id')
      .notNull()
      .references(() => categories.id, { onDelete: 'restrict' }),
    isPrimary: boolean('is_primary').notNull().default(false),
  },
  (t) => [
    primaryKey({ columns: [t.productId, t.categoryId] }),
    uniqueIndex('product_categories_primary_uq')
      .on(t.productId)
      .where(sql`is_primary`),
    index('product_categories_category_idx').on(t.categoryId),
  ],
);

export const productIngredients = pgTable(
  'product_ingredients',
  {
    id: idColumn(),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    ingredientId: uuid('ingredient_id')
      .notNull()
      .references(() => ingredients.id, { onDelete: 'restrict' }),
    strengthValue: numeric('strength_value', { precision: 14, scale: 4, mode: 'number' }),
    strengthUnit: varchar('strength_unit', { length: 20 }),
    strengthBasis: varchar('strength_basis', { length: 60 }),
    strengthText: varchar('strength_text', { length: 120 }),
    isActive: boolean('is_active').notNull().default(true),
    sortOrder: integer('sort_order').notNull().default(0),
    ...provenanceColumns(usersId, dataSourcesId),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique('product_ingredients_product_ingredient_uq').on(t.productId, t.ingredientId),
    index('product_ingredients_ingredient_idx').on(t.ingredientId),
    check(
      'product_ingredients_unit_ck',
      sql`${t.strengthValue} IS NULL OR ${t.strengthUnit} IS NOT NULL`,
    ),
    ...provenanceChecks('product_ingredients', t),
  ],
);

export const productFacts = pgTable(
  'product_facts',
  {
    id: idColumn(),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    factType: factTypeEnum('fact_type').notNull(),
    contentHtml: text('content_html').notNull(),
    contentText: text('content_text').notNull(),
    ...provenanceColumns(usersId, dataSourcesId),
    updatedBy: uuid('updated_by').references(usersId, { onDelete: 'set null' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique('product_facts_product_type_uq').on(t.productId, t.factType),
    index('product_facts_verification_idx').on(t.verificationStatus),
    index('product_facts_data_source_idx').on(t.dataSourceId),
    ...provenanceChecks('product_facts', t),
  ],
);

export const productDiseases = pgTable(
  'product_diseases',
  {
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    diseaseId: uuid('disease_id')
      .notNull()
      .references(() => diseases.id, { onDelete: 'restrict' }),
    relationType: diseaseRelationEnum('relation_type').notNull(),
    ...provenanceColumns(usersId, dataSourcesId),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.productId, t.diseaseId] }),
    index('product_diseases_disease_idx').on(t.diseaseId),
    ...provenanceChecks('product_diseases', t),
  ],
);

export const productImages = pgTable(
  'product_images',
  {
    id: idColumn(),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    mediaId: uuid('media_id')
      .notNull()
      .references(() => mediaFiles.id, { onDelete: 'restrict' }),
    alt: varchar('alt', { length: 200 }),
    sortOrder: integer('sort_order').notNull().default(0),
    isPrimary: boolean('is_primary').notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('product_images_primary_uq')
      .on(t.productId)
      .where(sql`is_primary`),
    unique('product_images_product_media_uq').on(t.productId, t.mediaId),
    index('product_images_product_sort_idx').on(t.productId, t.sortOrder),
  ],
);

export const productReferences = pgTable(
  'product_references',
  {
    id: idColumn(),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    title: varchar('title', { length: 300 }).notNull(),
    url: varchar('url', { length: 500 }),
    publisher: varchar('publisher', { length: 200 }),
    publishedOn: date('published_on', { mode: 'string' }),
    accessedAt: date('accessed_at', { mode: 'string' }),
    dataSourceId: uuid('data_source_id').references(() => dataSources.id, { onDelete: 'restrict' }),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [
    index('product_references_product_idx').on(t.productId, t.sortOrder),
    check('product_references_url_date_ck', sql`${t.url} IS NULL OR ${t.accessedAt} IS NOT NULL`),
  ],
);

/** Phi chuẩn hóa cho tìm kiếm – cập nhật bằng hàm SQL refresh_product_search(). */
export const productSearch = pgTable(
  'product_search',
  {
    productId: uuid('product_id')
      .primaryKey()
      .references(() => products.id, { onDelete: 'cascade' }),
    nameNorm: text('name_norm').notNull(),
    codeNorm: text('code_norm').notNull(),
    searchText: text('search_text').notNull(),
    tsv: tsvector('tsv')
      .notNull()
      .generatedAlwaysAs(sql`to_tsvector('simple'::regconfig, "search_text")`),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('product_search_name_trgm_idx').using('gin', t.nameNorm.op('gin_trgm_ops')),
    index('product_search_text_trgm_idx').using('gin', t.searchText.op('gin_trgm_ops')),
    index('product_search_tsv_idx').using('gin', t.tsv),
    index('product_search_code_idx').on(t.codeNorm),
  ],
);
