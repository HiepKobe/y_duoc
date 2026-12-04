'use client';

import Link from 'next/link';
import { LogoutButtons } from '@/components/auth/logout-buttons';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from '@/lib/auth/auth-context';

/**
 * Trang vào khu quản trị. Dashboard, quản lý nội dung, hàng đợi duyệt được xây ở Giai đoạn 5
 * (docs/ROADMAP.md) – trang này không hiển thị nút chức năng chưa có.
 */
export function AdminHome() {
  const { state } = useAuth();
  if (state.status !== 'authenticated') return null;
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 space-y-6 px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-semibold">Quản trị</h1>
      <Card>
        <CardHeader>
          <CardTitle>
            <h2>Xin chào, {state.me.user.fullName}</h2>
          </CardTitle>
          <CardDescription>
            Vai trò: {state.me.roles.join(', ')} · {state.me.permissions.length} quyền
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          <p className="text-muted-foreground">
            Giao diện quản trị nội dung đang được xây dựng (Giai đoạn 5). Hiện các chức năng quản
            trị dùng qua API (<code>/api/docs</code>).
          </p>
          <p>
            <Link href="/tai-khoan" className="text-primary hover:underline">
              Tài khoản của tôi
            </Link>
          </p>
          <LogoutButtons />
        </CardContent>
      </Card>
    </main>
  );
}
