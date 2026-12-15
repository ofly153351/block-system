import { NextRequest } from "next/server";
import { SESSION_COOKIE } from "../../../../features/auth/constants";
import { authContent } from "../../../../features/auth/content";
import { getAuthService } from "../../../../lib/auth/runtime";
import { jsonError, jsonResponse } from "../../../../lib/auth/route-utils";

export async function GET(request: NextRequest) {
  const sessionToken = request.cookies.get(SESSION_COOKIE)?.value;
  const user = getAuthService().getCurrentUser(sessionToken);
  if (!user) return jsonError(401, "UNAUTHENTICATED", authContent.apiErrors.unauthenticated);
  return jsonResponse({ user });
}
