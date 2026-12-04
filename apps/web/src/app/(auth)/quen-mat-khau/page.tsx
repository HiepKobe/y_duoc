import type { Metadata } from 'next';
import Link from 'next/link';
import { AuthCard } from '@/components/auth/auth-card';
import { ForgotForm } from './forgot-form';

export const metadata: Metadata = { title: 'Quên mật khẩu', robots: { index: false } };

export default function ForgotPasswordPage() {
  return (
    <AuthCard
      title="Quên mật khẩu"
      description="Nhập email, chúng tôi sẽ gửi liên kết đặt lại mật khẩu (hiệu lực có thời hạn, dùng một lần)."
      footer={
        <Link href="/dang-nhap" className="font-medium text-primary hover:underline">
          Quay lại đăng nhập
        </Link>
      }
    >
      <ForgotForm />
    </AuthCard>
  );
}
