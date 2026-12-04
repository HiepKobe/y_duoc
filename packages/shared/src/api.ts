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
