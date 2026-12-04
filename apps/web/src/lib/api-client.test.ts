import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiData, apiFetch, ApiError, tokenStore } from './api-client';

function json(status: number, body: unknown): Response {
  return new Response(status === 204 ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('api-client', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
    tokenStore.set(null);
  });
  afterEach(() => {
    fetchMock.mockReset();
    vi.unstubAllGlobals();
  });

  it('gắn Bearer token và trả data', async () => {
    tokenStore.set('tok-1');
    fetchMock.mockResolvedValueOnce(json(200, { data: { ok: true } }));
    await expect(apiData('/auth/me')).resolves.toEqual({ ok: true });
    const init = fetchMock.mock.calls[0]![1]!;
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer tok-1');
  });

  it('nhiều request cùng gặp 401 → chỉ refresh MỘT lần rồi gửi lại tất cả', async () => {
    tokenStore.set('expired');
    let refreshCalls = 0;
    fetchMock.mockImplementation(async (input, init) => {
      const url = String(input);
      const auth = (init?.headers as Record<string, string> | undefined)?.Authorization;
      if (url.endsWith('/auth/refresh')) {
        refreshCalls++;
        expect((init?.headers as Record<string, string>)['X-Requested-With']).toBe('fetch');
        await new Promise((r) => setTimeout(r, 10));
        return json(200, { data: { accessToken: 'fresh', tokenType: 'Bearer', expiresIn: 900 } });
      }
      return auth === 'Bearer fresh'
        ? json(200, { data: url })
        : json(401, { error: { code: 'UNAUTHENTICATED', message: 'Hết hạn' } });
    });
    const results = await Promise.all([apiData('/a'), apiData('/b'), apiData('/c')]);
    expect(results).toEqual(['/api/v1/a', '/api/v1/b', '/api/v1/c']);
    expect(refreshCalls).toBe(1);
    expect(tokenStore.get()).toBe('fresh');
  });

  it('refresh thất bại → xóa token, ném lỗi 401', async () => {
    tokenStore.set('expired');
    fetchMock.mockImplementation(async (input) =>
      String(input).endsWith('/auth/refresh')
        ? json(401, { error: { code: 'REFRESH_TOKEN_INVALID', message: 'Phiên hết hạn' } })
        : json(401, { error: { code: 'UNAUTHENTICATED', message: 'Hết hạn' } }),
    );
    await expect(apiFetch('/auth/me')).rejects.toMatchObject({ status: 401 });
    expect(tokenStore.get()).toBeNull();
  });

  it('lỗi chuẩn hóa thành ApiError có code/details; request anonymous không refresh', async () => {
    tokenStore.set('tok');
    fetchMock.mockResolvedValueOnce(
      json(400, {
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Dữ liệu không hợp lệ',
          details: [{ field: 'email', code: 'invalid', message: 'Email không hợp lệ' }],
        },
      }),
    );
    const err = await apiFetch('/auth/login', { method: 'POST', anonymous: true }).catch(
      (e: unknown) => e,
    );
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ code: 'VALIDATION_ERROR', details: [{ field: 'email' }] });
    const init = fetchMock.mock.calls[0]![1]!;
    expect((init.headers as Record<string, string>).Authorization).toBeUndefined();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('mất mạng → ApiError NETWORK_ERROR', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await expect(apiFetch('/x')).rejects.toMatchObject({ code: 'NETWORK_ERROR' });
  });
});
