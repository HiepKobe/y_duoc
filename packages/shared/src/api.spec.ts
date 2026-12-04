import { describe, expect, it } from 'vitest';
import { API_PREFIX, isHealthResponse } from './api.js';

describe('API_PREFIX', () => {
  it('dùng versioning /api/v1', () => {
    expect(API_PREFIX).toBe('api/v1');
  });
});

describe('isHealthResponse', () => {
  it('chấp nhận payload hợp lệ', () => {
    expect(
      isHealthResponse({
        status: 'ok',
        service: 'api',
        version: '0.1.0',
        timestamp: new Date().toISOString(),
        uptimeSeconds: 1,
      }),
    ).toBe(true);
  });

  it('từ chối payload thiếu trường hoặc sai kiểu', () => {
    expect(isHealthResponse(null)).toBe(false);
    expect(isHealthResponse({ status: 'ok' })).toBe(false);
    expect(
      isHealthResponse({
        status: 'down',
        service: 'api',
        version: '1',
        timestamp: '',
        uptimeSeconds: 0,
      }),
    ).toBe(false);
  });
});
