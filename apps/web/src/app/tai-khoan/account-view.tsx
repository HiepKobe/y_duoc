'use client';

import Link from 'next/link';
import { LogoutButtons } from '@/components/auth/logout-buttons';
import { Can } from '@/components/auth/can';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth, usePermission } from '@/lib/auth/auth-context';
import { ChangePasswordForm } from './change-password-form';
import { ProfileForm } from './profile-form';

export function AccountView() {
  const { state } = useAuth();
  const canEdit = usePermission('profile:update_own');
  if (state.status !== 'authenticated') return null;
  const { user, roles } = state.me;

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 space-y-6 px-4 py-8 sm:px-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Tài khoản của tôi</h1>
          <p className="text-muted-foreground">
            {user.email} · Vai trò: {roles.join(', ') || 'Chưa có thông tin'}
          </p>
        </div>
        <Can permission="dashboard:read">
          <Button asChild>
            <Link href="/admin">Vào trang quản trị</Link>
          </Button>
        </Can>
      </header>

      <Card>
        <CardHeader>
          <CardTitle>
            <h2>Hồ sơ</h2>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {/* key: dựng lại form khi hồ sơ được tải lại */}
          <ProfileForm
            key={`${user.fullName}|${user.phone ?? ''}`}
            fullName={user.fullName}
            phone={user.phone}
            canEdit={canEdit}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>
            <h2>Đổi mật khẩu</h2>
          </CardTitle>
          <CardDescription>
            Sau khi đổi, các phiên trên thiết bị khác sẽ bị đăng xuất.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {canEdit ? (
            <ChangePasswordForm />
          ) : (
            <p className="text-sm text-muted-foreground">
              Tài khoản của bạn không có quyền đổi mật khẩu tại đây. Hãy dùng chức năng Quên mật
              khẩu.
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>
            <h2>Phiên đăng nhập</h2>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <LogoutButtons />
        </CardContent>
      </Card>
    </main>
  );
}
