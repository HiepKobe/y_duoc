import { sql, type SQL } from 'drizzle-orm';
import {
  check,
  customType,
  date,
  pgEnum,
  text,
  timestamp,
  uuid,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import {
  CONTACT_STATUSES,
  CONTENT_ENTITIES,
  CONTENT_STATUSES,
  DATA_SOURCE_TYPES,
  DISEASE_RELATIONS,
  FACT_TYPES,
  IMPORT_JOB_STATUSES,
  PRESCRIPTION_TYPES,
  PRODUCT_TYPES,
  RECORD_STATUSES,
  REGISTRATION_STATUSES,
  REVISION_STATUSES,
  SLUG_ENTITIES,
  USER_STATUSES,
  VERIFICATION_STATUSES,
} from '@yduoc/shared';
import { v7 as uuidv7 } from 'uuid';

/* ---------- Enum PG (giá trị lấy từ @yduoc/shared) ---------- */
export const contentStatusEnum = pgEnum('content_status', CONTENT_STATUSES);
export const recordStatusEnum = pgEnum('record_status', RECORD_STATUSES);
export const userStatusEnum = pgEnum('user_status', USER_STATUSES);
export const verificationStatusEnum = pgEnum('verification_status', VERIFICATION_STATUSES);
export const productTypeEnum = pgEnum('product_type', PRODUCT_TYPES);
export const prescriptionTypeEnum = pgEnum('prescription_type', PRESCRIPTION_TYPES);
export const registrationStatusEnum = pgEnum('registration_status', REGISTRATION_STATUSES);
export const factTypeEnum = pgEnum('fact_type', FACT_TYPES);
export const dataSourceTypeEnum = pgEnum('data_source_type', DATA_SOURCE_TYPES);
export const revisionStatusEnum = pgEnum('revision_status', REVISION_STATUSES);
export const contentEntityEnum = pgEnum('content_entity', CONTENT_ENTITIES);
export const slugEntityEnum = pgEnum('slug_entity', SLUG_ENTITIES);
export const diseaseRelationEnum = pgEnum('disease_relation', DISEASE_RELATIONS);
export const contactStatusEnum = pgEnum('contact_status', CONTACT_STATUSES);
export const importJobStatusEnum = pgEnum('import_job_status', IMPORT_JOB_STATUSES);

/* ---------- Kiểu tùy biến ---------- */
export const citext = customType<{ data: string }>({ dataType: () => 'citext' });
export const tsvector = customType<{ data: string }>({ dataType: () => 'tsvector' });

/* ---------- Cột dùng lặp lại ---------- */

/** UUID v7 do ứng dụng sinh; DB default gen_random_uuid() làm dự phòng. */
export const idColumn = () =>
  uuid('id')
    .primaryKey()
    .defaultRandom()
    .$defaultFn(() => uuidv7());

const tz = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });

export const createdAt = () => tz('created_at').notNull().defaultNow();
export const updatedAt = () => tz('updated_at').notNull().defaultNow();

export const timestamps = () => ({
  createdAt: createdAt(),
  updatedAt: updatedAt(),
  deletedAt: tz('deleted_at'),
});

export const tzColumn = tz;

/** Cột chuẩn hóa tiếng Việt (generated) – hàm vi_normalize tạo trong migration bootstrap. */
export const normColumn = (name: string, expr: SQL) => text(name).notNull().generatedAlwaysAs(expr);

/**
 * Tạo cột created_by / updated_by tham chiếu users.id (truyền vào để tránh import vòng).
 */
export function actorColumns(usersId: () => AnyPgColumn) {
  return {
    createdBy: uuid('created_by').references(usersId, { onDelete: 'set null' }),
    updatedBy: uuid('updated_by').references(usersId, { onDelete: 'set null' }),
  };
}

/** Bộ cột provenance (DATABASE_DESIGN §3.1). */
export function provenanceColumns(usersId: () => AnyPgColumn, dataSourcesId: () => AnyPgColumn) {
  return {
    verificationStatus: verificationStatusEnum('verification_status').notNull().default('PENDING'),
    verifiedBy: uuid('verified_by').references(usersId, { onDelete: 'set null' }),
    verifiedAt: tz('verified_at'),
    dataSourceId: uuid('data_source_id').references(dataSourcesId, { onDelete: 'restrict' }),
    sourceUrl: text('source_url'),
    sourceAccessedAt: date('source_accessed_at', { mode: 'string' }),
    sourceNote: text('source_note'),
  };
}

interface ProvenanceCols {
  verificationStatus: AnyPgColumn;
  verifiedBy: AnyPgColumn;
  verifiedAt: AnyPgColumn;
  dataSourceId: AnyPgColumn;
  sourceUrl: AnyPgColumn;
  sourceAccessedAt: AnyPgColumn;
}

/** CHECK: VERIFIED ⇒ có người duyệt + thời điểm + nguồn; có URL nguồn ⇒ có ngày truy cập. */
export function provenanceChecks(table: string, t: ProvenanceCols) {
  return [
    check(
      `${table}_verified_requires_source_ck`,
      sql`${t.verificationStatus} <> 'VERIFIED' OR (${t.verifiedBy} IS NOT NULL AND ${t.verifiedAt} IS NOT NULL AND (${t.dataSourceId} IS NOT NULL OR ${t.sourceUrl} IS NOT NULL))`,
    ),
    check(
      `${table}_source_url_date_ck`,
      sql`${t.sourceUrl} IS NULL OR ${t.sourceAccessedAt} IS NOT NULL`,
    ),
  ];
}

/** CHECK: is_sample ⇔ tên bắt đầu bằng "[MẪU]". */
export function sampleNameCheck(table: string, isSample: AnyPgColumn, name: AnyPgColumn) {
  return check(
    `${table}_sample_prefix_ck`,
    sql`(${isSample} AND ${name} LIKE '[MẪU]%') OR (NOT ${isSample} AND ${name} NOT LIKE '[MẪU]%')`,
  );
}

/** Điều kiện partial index: chưa xóa mềm. */
export const notDeleted = sql`deleted_at IS NULL`;
