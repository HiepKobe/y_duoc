/** Tiền tố phiên bản cho mọi REST endpoint của backend. */
export const API_PREFIX = 'api/v1' as const;

/** Kết quả trả về của GET /api/v1/health. */
export interface HealthResponse {
  status: 'ok';
  service: string;
  version: string;
  timestamp: string;
  uptimeSeconds: number;
}

export function isHealthResponse(value: unknown): value is HealthResponse {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    v.status === 'ok' &&
    typeof v.service === 'string' &&
    typeof v.version === 'string' &&
    typeof v.timestamp === 'string' &&
    typeof v.uptimeSeconds === 'number'
  );
}

export interface ReadinessResponse {
  status: 'ok' | 'error';
  checks: Record<string, { status: 'up' | 'down'; latencyMs?: number; error?: string }>;
}

/** Phân trang chuẩn (API_DOCUMENTATION §2). */
export interface PageMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface Paginated<T> {
  data: T[];
  meta: PageMeta;
}

export interface DataResponse<T> {
  data: T;
}

/** Mã lỗi chuẩn (API_DOCUMENTATION §3). */
export const ERROR_CODES = [
  'VALIDATION_ERROR',
  'BAD_REQUEST',
  'UNAUTHENTICATED',
  'INVALID_CREDENTIALS',
  'REFRESH_TOKEN_INVALID',
  'FORBIDDEN',
  'ACCOUNT_LOCKED',
  'PRIVILEGE_ESCALATION',
  'NOT_FOUND',
  'CONFLICT',
  'INVALID_STATE_TRANSITION',
  'PUBLISHED_EDIT_REQUIRES_REVIEW',
  'REFERENCE_CONFLICT',
  'PAYLOAD_TOO_LARGE',
  'UNSUPPORTED_MEDIA_TYPE',
  'IMPORT_VALIDATION_FAILED',
  'RATE_LIMITED',
  'TOO_MANY_LOGIN_ATTEMPTS',
  'SERVICE_UNAVAILABLE',
  'INTERNAL_ERROR',
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

export interface ApiErrorDetail {
  field?: string;
  code: string;
  message: string;
}

export interface ApiErrorBody {
  error: {
    code: ErrorCode;
    message: string;
    details?: ApiErrorDetail[];
    requestId?: string;
  };
}
