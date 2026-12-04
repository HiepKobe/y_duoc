import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { AuthCard } from '@/components/auth/auth-card';
import { LoginForm } from './login-form';

export const metadata: Metadata = { title: 'Đăng nhập', robots: { index: false } };

export default function LoginPage() {
  return (
    <AuthCard
      title="Đăng nhập"
      description="Đăng nhập để lưu sản phẩm yêu thích và quản lý tài khoản."
      footer={
        <>
          Chưa có tài khoản?{' '}
          <Link href="/dang-ky" className="font-medium text-primary hover:underline">
            Đăng ký
          </Link>
        </>
      }
    >
      <Suspense>
        <LoginForm />
      </Suspense>
    </AuthCard>
  );
}
