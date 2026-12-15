import { NextRequest, NextResponse } from "next/server";

// Keep Proxy independent from shared modules; the page validates the session server-side.
const SESSION_COOKIE = "block_system_session";
const PROTECTED_PATHS = ["/", "/pages", "/admin/users"];

export function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const protectedPath = PROTECTED_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`));
  if (protectedPath && !request.cookies.has(SESSION_COOKIE)) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/", "/pages/:path*", "/admin/users/:path*"],
};
