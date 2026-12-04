/**
 * Đọc và kiểm tra biến môi trường khi khởi động.
 * Sai cấu hình thì dừng ngay, không chạy với giá trị mặc định sai lệch.
 */
export interface AppEnv {
  NODE_ENV: 'development' | 'test' | 'production';
  API_PORT: number;
  CORS_ORIGINS: string[];
}

const NODE_ENVS = ['development', 'test', 'production'] as const;

export function validateEnv(raw: Record<string, unknown>): AppEnv {
  const errors: string[] = [];

  const nodeEnv = (raw.NODE_ENV ?? 'development') as string;
  if (!NODE_ENVS.includes(nodeEnv as AppEnv['NODE_ENV'])) {
    errors.push(`NODE_ENV phải là một trong: ${NODE_ENVS.join(', ')}`);
  }

  const portRaw = typeof raw.API_PORT === 'string' ? raw.API_PORT : '4000';
  const port = Number(portRaw);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    errors.push(`API_PORT không hợp lệ: ${portRaw}`);
  }

  const corsRaw = typeof raw.CORS_ORIGINS === 'string' ? raw.CORS_ORIGINS : 'http://localhost:3000';
  const corsOrigins = corsRaw
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  if (errors.length > 0) {
    throw new Error(`Cấu hình môi trường không hợp lệ:\n- ${errors.join('\n- ')}`);
  }

  return {
    NODE_ENV: nodeEnv as AppEnv['NODE_ENV'],
    API_PORT: port,
    CORS_ORIGINS: corsOrigins,
  };
}
