import { NextRequest } from "next/server";
import { SESSION_COOKIE } from "../../../../features/auth/constants";
import { getAuthService } from "../../../../lib/auth/runtime";
import { jsonResponse, sameOriginError } from "../../../../lib/auth/route-utils";

export async function POST(request: NextRequest) {
  const originError = sameOriginError(request);
  if (originError) return originError;

  const token = request.cookies.get(SESSION_COOKIE)?.value;
  getAuthService().logout(token);

  const response = jsonResponse({ success: true });
  response.cookies.set(SESSION_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
    expires: new Date(0),
  });
  return response;
}
