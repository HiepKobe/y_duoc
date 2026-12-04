'use client';

import type { Permission } from '@yduoc/shared';
import { ShieldAlert } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { checkPermissions, useAuth } from '@/lib/auth/auth-context';

interface SessionGateProps {
  /** Quyền tối thiểu để xem khu vực (vd. `dashboard:read` cho /admin). */
  permission?: Permission;
  children: ReactNode;
}

/**
 * Bảo vệ khu vực cần đăng nhập phía client (access token chỉ ở bộ nhớ trình duyệt nên server
 * component không biết user). proxy.ts đã chặn sớm khi không có cờ phiên; API kiểm tra quyền thật.
 */
export function SessionGate({ permission, children }: SessionGateProps) {
  const { state } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (state.status === 'anonymous') {
      router.replace(`/dang-nhap?next=${encodeURIComponent(pathname)}`);
    }
  }, [state.status, router, pathname]);

  if (state.status !== 'authenticated') {
    return (
      <div
        role="status"
        aria-live="polite"
        className="flex flex-1 items-center justify-center gap-2 p-10 text-muted-foreground"
      >
        <Spinner aria-hidden />
        {state.status === 'loading'
          ? 'Đang kiểm tra phiên đăng nhập…'
          : 'Đang chuyển tới trang đăng nhập…'}
      </div>
    );
  }

  if (permission && !checkPermissions(state.permissions, [permission], 'all')) {
    return (
      <main className="mx-auto flex w-full max-w-lg flex-1 flex-col items-center justify-center gap-4 p-10 text-center">
        <ShieldAlert aria-hidden className="size-10 text-destructive" />
        <h1 className="text-xl font-semibold">Bạn không có quyền truy cập khu vực này</h1>
        <p className="text-muted-foreground">
          Tài khoản <strong>{state.me.user.email}</strong> chưa được cấp quyền cần thiết. Liên hệ
          quản trị viên nếu bạn cho rằng đây là nhầm lẫn.
        </p>
        <Button asChild variant="outline">
          <Link href="/tai-khoan">Về trang tài khoản</Link>
        </Button>
      </main>
    );
  }

  return children;
}
