'use client';

import {
  hasPermission,
  type AccessTokenResponse,
  type AuthMe,
  type LoginInput,
  type Permission,
  type RegisterInput,
} from '@yduoc/shared';
import { useQueryClient } from '@tanstack/react-query';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { apiData, apiFetch, hasSessionHint, refreshAccessToken, tokenStore } from '../api-client';

export type AuthState =
  | { status: 'loading' }
  | { status: 'anonymous' }
  | { status: 'authenticated'; me: AuthMe; permissions: ReadonlySet<string> };

export interface AuthContextValue {
  state: AuthState;
  login(input: LoginInput): Promise<AuthMe>;
  register(input: RegisterInput): Promise<void>;
  logout(): Promise<void>;
  logoutAll(): Promise<void>;
  /** Tải lại /auth/me (sau khi đổi hồ sơ, được gán quyền…). */
  reload(): Promise<void>;
  /** Đặt access token mới (đổi mật khẩu trả token mới) và tải lại hồ sơ. */
  acceptToken(token: AccessTokenResponse): Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function authenticated(me: AuthMe): AuthState {
  return { status: 'authenticated', me, permissions: new Set(me.permissions) };
}

/**
 * Trạng thái đăng nhập phía trình duyệt. Chỉ phục vụ UX (ẩn/hiện, chuyển trang):
 * mọi quyết định quyền cuối cùng do API thực hiện (CLAUDE.md – Backend quyết định quyền).
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: 'loading' });
  const queryClient = useQueryClient();

  const loadMe = useCallback(async (): Promise<AuthMe | null> => {
    try {
      const me = await apiData<AuthMe>('/auth/me');
      setState(authenticated(me));
      return me;
    } catch {
      tokenStore.set(null);
      setState({ status: 'anonymous' });
      return null;
    }
  }, []);

  // Khởi động: có cờ phiên → thử refresh (cookie httpOnly) rồi lấy hồ sơ.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      if (!hasSessionHint()) {
        if (!cancelled) setState({ status: 'anonymous' });
        return;
      }
      const token = await refreshAccessToken().catch(() => null);
      if (cancelled) return;
      if (!token) setState({ status: 'anonymous' });
      else await loadMe();
    })();
    return () => {
      cancelled = true;
    };
  }, [loadMe]);

  // Phiên bị thu hồi giữa chừng (refresh thất bại) → về trạng thái chưa đăng nhập.
  useEffect(
    () =>
      tokenStore.subscribe((token) => {
        if (token !== null) return;
        setState((prev) => (prev.status === 'authenticated' ? { status: 'anonymous' } : prev));
        queryClient.clear();
      }),
    [queryClient],
  );

  const login = useCallback(
    async (input: LoginInput) => {
      const access = await apiData<AccessTokenResponse>('/auth/login', {
        method: 'POST',
        body: input,
        anonymous: true,
      });
      tokenStore.set(access.accessToken);
      const me = await apiData<AuthMe>('/auth/me');
      queryClient.clear();
      setState(authenticated(me));
      return me;
    },
    [queryClient],
  );

  const register = useCallback(async (input: RegisterInput) => {
    await apiFetch('/auth/register', { method: 'POST', body: input, anonymous: true });
  }, []);

  const endSession = useCallback(() => {
    tokenStore.set(null);
    queryClient.clear();
    setState({ status: 'anonymous' });
  }, [queryClient]);

  const logout = useCallback(async () => {
    try {
      await apiFetch('/auth/logout', { method: 'POST', anonymous: true });
    } finally {
      endSession();
    }
  }, [endSession]);

  const logoutAll = useCallback(async () => {
    await apiFetch('/auth/logout-all', { method: 'POST' });
    endSession();
  }, [endSession]);

  const reload = useCallback(async () => {
    await loadMe();
  }, [loadMe]);

  const acceptToken = useCallback(
    async (token: AccessTokenResponse) => {
      tokenStore.set(token.accessToken);
      await loadMe();
    },
    [loadMe],
  );

  const value = useMemo<AuthContextValue>(
    () => ({ state, login, register, logout, logoutAll, reload, acceptToken }),
    [state, login, register, logout, logoutAll, reload, acceptToken],
  );
  return <AuthContext value={value}>{children}</AuthContext>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth phải dùng bên trong <AuthProvider>');
  return ctx;
}

/** `true` khi user có TẤT CẢ quyền yêu cầu (hoặc `mode: 'any'` – ít nhất một). */
export function usePermission(
  required: Permission | readonly Permission[],
  mode: 'all' | 'any' = 'all',
): boolean {
  const { state } = useAuth();
  if (state.status !== 'authenticated') return false;
  const list = typeof required === 'string' ? [required] : required;
  return checkPermissions(state.permissions, list, mode);
}

export function checkPermissions(
  granted: ReadonlySet<string>,
  required: readonly Permission[],
  mode: 'all' | 'any',
): boolean {
  if (mode === 'any') return required.some((p) => hasPermission(granted, p));
  return hasPermission(granted, ...required);
}
