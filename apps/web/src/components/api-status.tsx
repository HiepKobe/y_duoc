'use client';

import { isHealthResponse } from '@yduoc/shared';
import { useEffect, useState } from 'react';
import { publicEnv } from '@/lib/env';

type Status =
  { kind: 'loading' } | { kind: 'ok'; version: string } | { kind: 'error'; message: string };

/** Hiển thị trạng thái kết nối tới backend (GET /health). Dùng để kiểm tra khung dự án. */
export function ApiStatus() {
  const [status, setStatus] = useState<Status>({ kind: 'loading' });

  useEffect(() => {
    const controller = new AbortController();
    fetch(`${publicEnv.apiUrl}/health`, { signal: controller.signal, cache: 'no-store' })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const body: unknown = await res.json();
        if (!isHealthResponse(body)) throw new Error('Phản hồi không đúng định dạng');
        setStatus({ kind: 'ok', version: body.version });
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setStatus({
          kind: 'error',
          message: err instanceof Error ? err.message : 'Không kết nối được',
        });
      });
    return () => controller.abort();
  }, []);

  const label =
    status.kind === 'loading'
      ? 'Đang kiểm tra API…'
      : status.kind === 'ok'
        ? `API hoạt động (v${status.version})`
        : `Không kết nối được API: ${status.message}`;

  const dot =
    status.kind === 'ok'
      ? 'bg-emerald-500'
      : status.kind === 'error'
        ? 'bg-red-500'
        : 'bg-slate-400 motion-safe:animate-pulse';

  return (
    <p role="status" aria-live="polite" className="inline-flex items-center gap-2 text-sm">
      <span aria-hidden className={`size-2.5 rounded-full ${dot}`} />
      {label}
    </p>
  );
}
