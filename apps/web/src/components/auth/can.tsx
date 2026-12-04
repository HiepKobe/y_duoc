'use client';

import type { Permission } from '@yduoc/shared';
import type { ReactNode } from 'react';
import { usePermission } from '@/lib/auth/auth-context';

interface CanProps {
  /** Quyền cần có (mặc định: tất cả). */
  permission: Permission | readonly Permission[];
  mode?: 'all' | 'any';
  /** Hiển thị khi không đủ quyền (vd. nút disable kèm lý do). */
  fallback?: ReactNode;
  children: ReactNode;
}

/** Ẩn/hiện UI theo quyền. Chỉ là UX – API vẫn kiểm tra lại mọi request. */
export function Can({ permission, mode = 'all', fallback = null, children }: CanProps) {
  return usePermission(permission, mode) ? children : fallback;
}
