import type { AccessTokenResponse, ApiErrorBody, ApiErrorDetail, ErrorCode } from '@yduoc/shared';
import { publicEnv } from './env';

/** Lỗi API theo format chuẩn `{ error: { code, message, details, requestId } }`. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode | 'NETWORK_ERROR',
    message: string,
    readonly details: ApiErrorDetail[] = [],
    readonly requestId?: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/** Cookie cờ phiên (không chứa bí mật) do API đặt khi đăng nhập. */
export const SESSION_HINT_COOKIE = 'yd_session';

export function hasSessionHint(): boolean {
  if (typeof document === 'undefined') return false;
  return document.cookie.split(';').some((c) => c.trim().startsWith(`${SESSION_HINT_COOKIE}=`));
}

type Listener = (token: string | null) => void;

/**
 * Access token chỉ nằm trong bộ nhớ (không localStorage – SYSTEM_ARCHITECTURE §3.3).
 * Refresh token ở cookie httpOnly, trình duyệt tự gửi tới /api/v1/auth.
 */
class TokenStore {
  private token: string | null = null;
  private readonly listeners = new Set<Listener>();

  get(): string | null {
    return this.token;
  }

  set(token: string | null): void {
    this.token = token;
    for (const listener of this.listeners) listener(token);
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
}

export const tokenStore = new TokenStore();

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  signal?: AbortSignal;
  /** Không gửi access token và không tự refresh (đăng nhập, đăng ký…). */
  anonymous?: boolean;
}

async function parseError(res: Response): Promise<ApiError> {
  let body: Partial<ApiErrorBody> | undefined;
  try {
    body = (await res.json()) as Partial<ApiErrorBody>;
  } catch {
    body = undefined;
  }
  const err = body?.error;
  return new ApiError(
    res.status,
    err?.code ?? (res.status === 401 ? 'UNAUTHENTICATED' : 'INTERNAL_ERROR'),
    err?.message ?? 'Đã có lỗi xảy ra, vui lòng thử lại sau',
    err?.details ?? [],
    err?.requestId,
  );
}

async function rawFetch(path: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(`${publicEnv.apiUrl}${path}`, { credentials: 'same-origin', ...init });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err;
    throw new ApiError(0, 'NETWORK_ERROR', 'Không kết nối được máy chủ. Kiểm tra mạng và thử lại.');
  }
}

let refreshing: Promise<string | null> | null = null;

/**
 * Đổi refresh token lấy access token mới. Các request gặp 401 cùng lúc dùng chung MỘT lần refresh
 * (hàng đợi). Giữa các tab: Web Locks API tuần tự hóa, tab sau dùng cookie đã được tab trước xoay vòng
 * – tránh API hiểu nhầm là dùng lại token (thu hồi cả phiên).
 */
export function refreshAccessToken(): Promise<string | null> {
  refreshing ??= (async () => {
    const run = async (): Promise<string | null> => {
      const res = await rawFetch('/auth/refresh', {
        method: 'POST',
        headers: { 'X-Requested-With': 'fetch' },
      });
      if (!res.ok) {
        tokenStore.set(null);
        return null;
      }
      const body = (await res.json()) as { data: AccessTokenResponse };
      tokenStore.set(body.data.accessToken);
      return body.data.accessToken;
    };
    try {
      const locks = typeof navigator !== 'undefined' ? navigator.locks : undefined;
      return locks ? await locks.request('yd-auth-refresh', run) : await run();
    } catch (err) {
      if (err instanceof ApiError) {
        tokenStore.set(null);
        return null;
      }
      throw err;
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

function buildInit(options: RequestOptions, token: string | null): RequestInit {
  // X-Requested-With: API yêu cầu cho /auth/refresh, /auth/logout (chống CSRF dạng form).
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'X-Requested-With': 'fetch',
  };
  let body: BodyInit | undefined;
  if (options.body instanceof FormData) {
    body = options.body;
  } else if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(options.body);
  }
  if (token && !options.anonymous) headers.Authorization = `Bearer ${token}`;
  return { method: options.method ?? 'GET', headers, body, signal: options.signal };
}

/**
 * Gọi API. Gặp 401 khi đang có phiên → refresh một lần rồi gửi lại; refresh thất bại → phiên kết thúc
 * (tokenStore = null, AuthProvider chuyển về chưa đăng nhập) và ném lỗi 401.
 */
export async function apiFetch<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const token = tokenStore.get();
  let res = await rawFetch(path, buildInit(options, token));
  if (res.status === 401 && !options.anonymous && (token || hasSessionHint())) {
    const fresh = await refreshAccessToken();
    if (fresh) res = await rawFetch(path, buildInit(options, fresh));
  }
  if (!res.ok) throw await parseError(res);
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

/** Tiện ích: lấy `data` từ response `{ data }`. */
export async function apiData<T>(path: string, options?: RequestOptions): Promise<T> {
  return (await apiFetch<{ data: T }>(path, options)).data;
}
