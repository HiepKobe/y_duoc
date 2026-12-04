import { Injectable } from '@nestjs/common';
import type { HealthResponse } from '@yduoc/shared';

export const SERVICE_NAME = 'yduoc-api';
export const SERVICE_VERSION = process.env.npm_package_version ?? '0.1.0';

@Injectable()
export class HealthService {
  /**
   * Liveness check. Kiểm tra kết nối Postgres/Redis (readiness) sẽ được thêm
   * ở Giai đoạn 2, khi có tầng truy cập dữ liệu.
   */
  check(): HealthResponse {
    return {
      status: 'ok',
      service: SERVICE_NAME,
      version: SERVICE_VERSION,
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.round(process.uptime()),
    };
  }
}
