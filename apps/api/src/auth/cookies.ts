import type { CookieOptions, Request, Response } from 'express';
import { API_PREFIX } from '@yduoc/shared';

/** Refresh token (httpOnly, chỉ gửi tới /api/v1/auth). */
export const REFRESH_COOKIE = 'yd_rt';
/**
 * Cờ "có phiên" KHÔNG chứa bí mật (giá trị "1"), Path=/, không httpOnly: `proxy.ts` của web
 * redirect sớm và AuthProvider biết có nên gọi /auth/refresh hay không (refresh cookie có
 * Path=/api/v1/auth nên trang web không thấy). Quyền thật luôn do API quyết định.
 */
export const SESSION_HINT_COOKIE = 'yd_session';

export const REFRESH_COOKIE_PATH = `/${API_PREFIX}/auth`;

/** Đọc cookie từ header (tránh thêm cookie-parser cho 1 cookie). */
export function readCookie(req: Request, name: string): string | undefined {
  const header = req.headers.cookie;
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index === -1) continue;
    if (part.slice(0, index).trim() === name) {
      try {
        return decodeURIComponent(part.slice(index + 1).trim());
      } catch {
        return undefined;
      }
    }
  }
  return undefined;
}

export interface SessionCookieConfig {
  secure: boolean;
  maxAgeMs: number;
}

function base(config: SessionCookieConfig): CookieOptions {
  return { httpOnly: true, secure: config.secure, sameSite: 'lax' };
}

export function setSessionCookies(res: Response, token: string, config: SessionCookieConfig): void {
  res.cookie(REFRESH_COOKIE, token, {
    ...base(config),
    path: REFRESH_COOKIE_PATH,
    maxAge: config.maxAgeMs,
  });
  res.cookie(SESSION_HINT_COOKIE, '1', {
    ...base(config),
    httpOnly: false,
    path: '/',
    maxAge: config.maxAgeMs,
  });
}

export function clearSessionCookies(res: Response, config: SessionCookieConfig): void {
  res.clearCookie(REFRESH_COOKIE, { ...base(config), path: REFRESH_COOKIE_PATH });
  res.clearCookie(SESSION_HINT_COOKIE, { ...base(config), httpOnly: false, path: '/' });
}
