import { NextResponse, type NextRequest } from 'next/server';

/** Cookie cờ phiên do API đặt (không chứa bí mật). Trùng tên với SESSION_HINT_COOKIE của API. */
const SESSION_HINT_COOKIE = 'yd_session';

/**
 * Kiểm tra LẠC QUAN: chưa có phiên → chuyển tới trang đăng nhập kèm `next`.
 * Không quyết định quyền: trang admin kiểm tra permission qua /auth/me, API kiểm tra mọi request.
 */
export function proxy(request: NextRequest) {
  if (request.cookies.get(SESSION_HINT_COOKIE)?.value) return NextResponse.next();
  const url = request.nextUrl.clone();
  url.pathname = '/dang-nhap';
  url.search = '';
  url.searchParams.set('next', `${request.nextUrl.pathname}${request.nextUrl.search}`);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ['/admin/:path*', '/tai-khoan/:path*'],
};
