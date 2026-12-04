import type { NextConfig } from 'next';

/**
 * API chạy riêng (apps/api). Trình duyệt gọi `/api/v1/*` cùng origin với web, Next rewrite sang API:
 * cookie phiên (refresh token) là first-party, không cần CORS cho trình duyệt (SYSTEM_ARCHITECTURE §3.3).
 */
const apiInternalUrl = (process.env.API_INTERNAL_URL ?? 'http://localhost:4000').replace(
  /\/+$/,
  '',
);

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
  async rewrites() {
    return [{ source: '/api/v1/:path*', destination: `${apiInternalUrl}/api/v1/:path*` }];
  },
};

export default nextConfig;
