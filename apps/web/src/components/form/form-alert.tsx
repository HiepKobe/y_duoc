import { CircleAlert, CircleCheck } from 'lucide-react';
import type { ReactNode } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';

/** Thông báo cấp form (lỗi chung từ API / kết quả thành công), được đọc bởi trình đọc màn hình. */
export function FormAlert({ kind, children }: { kind: 'error' | 'success'; children: ReactNode }) {
  return (
    <Alert
      variant={kind === 'error' ? 'destructive' : 'default'}
      role={kind === 'error' ? 'alert' : 'status'}
    >
      {kind === 'error' ? <CircleAlert aria-hidden /> : <CircleCheck aria-hidden />}
      <AlertDescription>{children}</AlertDescription>
    </Alert>
  );
}
