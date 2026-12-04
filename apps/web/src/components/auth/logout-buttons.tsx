'use client';

import { LogOut } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { FormAlert } from '@/components/form/form-alert';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { ApiError } from '@/lib/api-client';
import { useAuth } from '@/lib/auth/auth-context';

export function LogoutButtons() {
  const { logout, logoutAll } = useAuth();
  const router = useRouter();
  const [pending, setPending] = useState<'one' | 'all' | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run(kind: 'one' | 'all') {
    setPending(kind);
    setError(null);
    try {
      await (kind === 'one' ? logout() : logoutAll());
      router.replace('/dang-nhap');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Không đăng xuất được, vui lòng thử lại');
      setPending(null);
    }
  }

  return (
    <div className="space-y-3">
      {error ? <FormAlert kind="error">{error}</FormAlert> : null}
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => void run('one')} disabled={pending !== null}>
          {pending === 'one' ? <Spinner aria-hidden /> : <LogOut aria-hidden />}
          Đăng xuất
        </Button>
        <Button variant="destructive" onClick={() => void run('all')} disabled={pending !== null}>
          {pending === 'all' ? <Spinner aria-hidden /> : null}
          Đăng xuất mọi thiết bị
        </Button>
      </div>
    </div>
  );
}
