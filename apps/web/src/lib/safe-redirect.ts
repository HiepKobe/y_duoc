/**
 * Chỉ chấp nhận đường dẫn nội bộ cho `?next=` (chống open redirect):
 * bắt đầu bằng một `/`, không phải `//` hay `/\`.
 */
export function safeNextPath(value: string | null | undefined, fallback = '/'): string {
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) {
    return fallback;
  }
  if (/[\r\n\t]/.test(value)) return fallback;
  return value;
}
