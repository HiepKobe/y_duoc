'use client';

import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/lib/auth/auth-context';

/** Liên kết Đăng nhập / Tài khoản theo trạng thái phiên. */
export function AuthNavLink() {
  const { state } = useAuth();
  if (state.status === 'loading') return <span className="h-8 w-24" aria-hidden />;
  return state.status === 'authenticated' ? (
    <Button asChild variant="outline">
      <Link href="/tai-khoan">Tài khoản: {state.me.user.fullName}</Link>
    </Button>
  ) : (
    <div className="flex gap-2">
      <Button asChild variant="outline">
        <Link href="/dang-nhap">Đăng nhập</Link>
      </Button>
      <Button asChild>
        <Link href="/dang-ky">Đăng ký</Link>
      </Button>
    </div>
  );
}
