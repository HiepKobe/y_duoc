import Link from 'next/link';
import type { ReactNode } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

/** Khung chung cho các trang đăng nhập / đăng ký / mật khẩu. */
export function AuthCard({
  title,
  description,
  children,
  footer,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <main className="flex flex-1 items-center justify-center bg-gradient-to-br from-[#eef6ff] to-[#ecfdf5] px-4 py-10 dark:from-[#0f2343] dark:to-[#022c22]">
      <div className="w-full max-w-md space-y-4">
        <Link
          href="/"
          className="block text-center text-sm font-semibold text-primary focus-visible:underline focus-visible:outline-none"
        >
          Y Dược · Tra cứu thông tin y dược
        </Link>
        <Card>
          <CardHeader>
            <CardTitle>
              <h1 className="text-xl font-semibold">{title}</h1>
            </CardTitle>
            {description ? <CardDescription>{description}</CardDescription> : null}
          </CardHeader>
          <CardContent className="space-y-4">{children}</CardContent>
        </Card>
        {footer ? <div className="text-center text-sm text-muted-foreground">{footer}</div> : null}
      </div>
    </main>
  );
}
