/**
 * Enum dùng chung FE/BE. Drizzle (pgEnum) và Zod đều tham chiếu từ đây,
 * nên thêm giá trị mới chỉ cần sửa một chỗ (kèm migration).
 */
export const CONTENT_STATUSES = [
  'DRAFT',
  'PENDING_REVIEW',
  'PUBLISHED',
  'REJECTED',
  'ARCHIVED',
] as const;
export type ContentStatus = (typeof CONTENT_STATUSES)[number];

export const RECORD_STATUSES = ['ACTIVE', 'INACTIVE'] as const;
export type RecordStatus = (typeof RECORD_STATUSES)[number];

export const USER_STATUSES = ['ACTIVE', 'LOCKED', 'DISABLED'] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

export const VERIFICATION_STATUSES = [
  'VERIFIED',
  'PENDING',
  'REFERENCE',
  'USER_CONTRIBUTED',
] as const;
export type VerificationStatus = (typeof VERIFICATION_STATUSES)[number];

export const PRODUCT_TYPES = [
  'DRUG',
  'SUPPLEMENT',
  'HERBAL',
  'MEDICAL_DEVICE',
  'PERSONAL_CARE',
] as const;
export type ProductType = (typeof PRODUCT_TYPES)[number];

export const PRESCRIPTION_TYPES = ['RX', 'OTC', 'NOT_APPLICABLE', 'UNKNOWN'] as const;
export type PrescriptionType = (typeof PRESCRIPTION_TYPES)[number];

export const REGISTRATION_STATUSES = [
  'ACTIVE',
  'EXPIRED',
  'REVOKED',
  'SUSPENDED',
  'UNKNOWN',
] as const;
export type RegistrationStatus = (typeof REGISTRATION_STATUSES)[number];

export const FACT_TYPES = [
  'DESCRIPTION',
  'COMPOSITION_NOTE',
  'CLAIMED_USES',
  'INDICATIONS',
  'DOSAGE_ADMINISTRATION',
  'STORAGE',
  'CONTRAINDICATIONS',
  'ADVERSE_EFFECTS',
  'INTERACTIONS',
  'WARNINGS_PRECAUTIONS',
] as const;
export type FactType = (typeof FACT_TYPES)[number];

export const DATA_SOURCE_TYPES = [
  'OFFICIAL',
  'MANUFACTURER',
  'REFERENCE',
  'USER_CONTRIBUTED',
  'INTERNAL_SAMPLE',
] as const;
export type DataSourceType = (typeof DATA_SOURCE_TYPES)[number];

export const REVISION_STATUSES = [
  'PENDING_REVIEW',
  'APPROVED',
  'REJECTED',
  'WITHDRAWN',
  'SUPERSEDED',
] as const;
export type RevisionStatus = (typeof REVISION_STATUSES)[number];

export const CONTENT_ENTITIES = ['PRODUCT', 'ARTICLE', 'INGREDIENT', 'DISEASE'] as const;
export type ContentEntity = (typeof CONTENT_ENTITIES)[number];

/** Loại thực thể có slug công khai (dùng cho slug_redirects). */
export const SLUG_ENTITIES = [
  'PRODUCT',
  'ARTICLE',
  'INGREDIENT',
  'DISEASE',
  'CATEGORY',
  'MANUFACTURER',
] as const;
export type SlugEntity = (typeof SLUG_ENTITIES)[number];

export const DISEASE_RELATIONS = ['LABELED_INDICATION', 'RELATED'] as const;
export type DiseaseRelation = (typeof DISEASE_RELATIONS)[number];

export const CONTACT_STATUSES = ['NEW', 'READ', 'ARCHIVED'] as const;
export type ContactStatus = (typeof CONTACT_STATUSES)[number];

export const IMPORT_JOB_STATUSES = [
  'VALIDATING',
  'VALIDATED',
  'IMPORTING',
  'COMPLETED',
  'FAILED',
  'CANCELLED',
] as const;
export type ImportJobStatus = (typeof IMPORT_JOB_STATUSES)[number];

/** Nhãn tiếng Việt để hiển thị. */
export const LABELS = {
  contentStatus: {
    DRAFT: 'Nháp',
    PENDING_REVIEW: 'Chờ duyệt',
    PUBLISHED: 'Đã xuất bản',
    REJECTED: 'Bị từ chối',
    ARCHIVED: 'Đã ẩn',
  },
  verificationStatus: {
    VERIFIED: 'Đã xác minh',
    PENDING: 'Chờ xác minh',
    REFERENCE: 'Tham khảo',
    USER_CONTRIBUTED: 'Người dùng đóng góp',
  },
  productType: {
    DRUG: 'Thuốc',
    SUPPLEMENT: 'Thực phẩm chức năng',
    HERBAL: 'Dược liệu – Đông y',
    MEDICAL_DEVICE: 'Thiết bị y tế',
    PERSONAL_CARE: 'Chăm sóc sức khỏe',
  },
  prescriptionType: {
    RX: 'Thuốc kê đơn',
    OTC: 'Không kê đơn',
    NOT_APPLICABLE: 'Không áp dụng',
    UNKNOWN: 'Chưa có thông tin',
  },
  registrationStatus: {
    ACTIVE: 'Đang lưu hành',
    EXPIRED: 'Hết hiệu lực',
    REVOKED: 'Đã thu hồi',
    SUSPENDED: 'Tạm ngừng lưu hành',
    UNKNOWN: 'Chưa có thông tin',
  },
  factType: {
    DESCRIPTION: 'Mô tả',
    COMPOSITION_NOTE: 'Ghi chú thành phần',
    CLAIMED_USES: 'Công dụng công bố',
    INDICATIONS: 'Chỉ định',
    DOSAGE_ADMINISTRATION: 'Liều dùng và cách dùng',
    STORAGE: 'Bảo quản',
    CONTRAINDICATIONS: 'Chống chỉ định',
    ADVERSE_EFFECTS: 'Tác dụng không mong muốn',
    INTERACTIONS: 'Tương tác thuốc',
    WARNINGS_PRECAUTIONS: 'Cảnh báo và thận trọng',
  },
  dataSourceType: {
    OFFICIAL: 'Nguồn chính thống',
    MANUFACTURER: 'Nhà sản xuất công bố',
    REFERENCE: 'Tài liệu tham khảo',
    USER_CONTRIBUTED: 'Người dùng đóng góp',
    INTERNAL_SAMPLE: 'Dữ liệu mẫu nội bộ',
  },
  diseaseRelation: {
    LABELED_INDICATION: 'Chỉ định theo nhãn',
    RELATED: 'Liên quan theo nguồn tham khảo',
  },
} as const satisfies Record<string, Record<string, string>>;

/** Câu chuẩn cho trường y khoa của dữ liệu mẫu (DATABASE_DESIGN §7). */
export const SAMPLE_MEDICAL_TEXT = 'Dữ liệu mẫu – không dùng cho mục đích y khoa.';
export const SAMPLE_PREFIX = '[MẪU]';
