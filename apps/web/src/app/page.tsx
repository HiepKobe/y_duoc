import { ApiStatus } from '@/components/api-status';
import { AuthNavLink } from '@/components/auth/auth-nav-link';

/**
 * Trang tạm của khung dự án (INIT). Trang chủ thật được xây ở Giai đoạn 4.
 */
export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center gap-6 px-6 py-24">
      <p className="text-sm font-medium tracking-wide text-sky-700 uppercase dark:text-sky-400">
        Khung dự án
      </p>
      <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
        Nền tảng tra cứu thông tin y dược
      </h1>
      <p className="text-slate-600 dark:text-slate-400">
        Đang trong giai đoạn khởi tạo. Các tính năng sẽ được xây dựng theo{' '}
        <code className="rounded bg-slate-100 px-1.5 py-0.5 text-[0.9em] dark:bg-slate-800">
          docs/ROADMAP.md
        </code>
        .
      </p>
      <ApiStatus />
      <AuthNavLink />
      <p className="border-l-4 border-emerald-500 pl-4 text-sm text-slate-600 dark:text-slate-400">
        Thông tin trên nền tảng chỉ mang tính tham khảo, không thay thế tư vấn, chẩn đoán hay chỉ
        định của bác sĩ, dược sĩ.
      </p>
    </main>
  );
}
