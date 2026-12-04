import { z } from 'zod';

/** Thông báo lỗi Zod mặc định bằng tiếng Việt. Gọi một lần khi khởi động (API, web). */
export function configureZodLocale(): void {
  z.config(z.locales.vi());
}
