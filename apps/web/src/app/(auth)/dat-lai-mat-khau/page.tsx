import type { Metadata } from 'next';
import { Suspense } from 'react';
import { AuthCard } from '@/components/auth/auth-card';
import { ResetForm } from './reset-form';

export const metadata: Metadata = {
  title: 'Đặt lại mật khẩu',
  robots: { index: false },
  // Token nằm trên URL: không gửi Referer ra ngoài.
  referrer: 'no-referrer',
};

export default function ResetPasswordPage() {
  return (
    <AuthCard
      title="Đặt lại mật khẩu"
      description="Sau khi đặt lại, mọi phiên đăng nhập cũ sẽ bị đăng xuất."
    >
      <Suspense>
        <ResetForm />
      </Suspense>
    </AuthCard>
  );
}
