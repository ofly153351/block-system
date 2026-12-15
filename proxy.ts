import { NextRequest, NextResponse } from "next/server";

// Keep Proxy independent from shared modules; the page validates the session server-side.
const SESSION_COOKIE = "block_system_session";
const ROLE_PAGE_PATHS = ["/user/pages", "/admin/pages", "/superadmin/pages", "/editor/pages", "/viewer/pages"];
const PROTECTED_PATHS = ["/", "/pages", "/admin/users", ...ROLE_PAGE_PATHS];

export function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const protectedPath = PROTECTED_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`));
  if (protectedPath && !request.cookies.has(SESSION_COOKIE)) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/", "/pages/:path*", "/admin/users/:path*", "/admin/pages/:path*", "/user/pages/:path*", "/superadmin/pages/:path*", "/editor/pages/:path*", "/viewer/pages/:path*"],
};
