import type { Metadata } from 'next';
import Link from 'next/link';
import { AuthCard } from '@/components/auth/auth-card';
import { RegisterForm } from './register-form';

export const metadata: Metadata = { title: 'Đăng ký', robots: { index: false } };

export default function RegisterPage() {
  return (
    <AuthCard
      title="Tạo tài khoản"
      description="Tài khoản người dùng giúp bạn lưu sản phẩm yêu thích. Nền tảng chỉ cung cấp thông tin tham khảo."
      footer={
        <>
          Đã có tài khoản?{' '}
          <Link href="/dang-nhap" className="font-medium text-primary hover:underline">
            Đăng nhập
          </Link>
        </>
      }
    >
      <RegisterForm />
    </AuthCard>
  );
}
