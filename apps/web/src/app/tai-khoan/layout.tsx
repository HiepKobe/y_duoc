import type { Metadata } from 'next';
import { SessionGate } from '@/components/auth/session-gate';

export const metadata: Metadata = { title: 'Tài khoản', robots: { index: false } };

export default function AccountLayout({ children }: LayoutProps<'/tai-khoan'>) {
  return <SessionGate>{children}</SessionGate>;
}
