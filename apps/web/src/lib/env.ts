/**
 * Biến môi trường public của web. NEXT_PUBLIC_* được Next nhúng lúc build,
 * nên phải truy cập trực tiếp bằng tên đầy đủ (không dùng process.env[key]).
 */
/** Mặc định gọi API qua rewrite cùng origin (next.config.ts) để cookie phiên là first-party. */
const DEFAULT_API_URL = '/api/v1';
const DEFAULT_SITE_URL = 'http://localhost:3000';

export function normalizeBaseUrl(value: string | undefined, fallback: string): string {
  const url = (value ?? '').trim() || fallback;
  return url.replace(/\/+$/, '');
}

export const publicEnv = {
  apiUrl: normalizeBaseUrl(process.env.NEXT_PUBLIC_API_URL, DEFAULT_API_URL),
  siteUrl: normalizeBaseUrl(process.env.NEXT_PUBLIC_SITE_URL, DEFAULT_SITE_URL),
} as const;
