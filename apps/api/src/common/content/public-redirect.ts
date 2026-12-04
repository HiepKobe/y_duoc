/** Phản hồi khi slug đã đổi: web gọi permanentRedirect() (API_DOCUMENTATION §6). */
export interface RedirectResponse {
  redirectTo: string;
}

export function isRedirect(value: unknown): value is RedirectResponse {
  return typeof value === 'object' && value !== null && 'redirectTo' in value;
}
