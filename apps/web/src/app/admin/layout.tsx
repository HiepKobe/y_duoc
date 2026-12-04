import type { Metadata } from 'next';
import { SessionGate } from '@/components/auth/session-gate';

export const metadata: Metadata = { title: 'Quản trị', robots: { index: false, follow: false } };

/** Khu vực quản trị: cần đăng nhập và quyền `dashboard:read` (RBAC_DESIGN §3). */
export default function AdminLayout({ children }: LayoutProps<'/admin'>) {
  return <SessionGate permission="dashboard:read">{children}</SessionGate>;
}
