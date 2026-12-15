import { NextRequest } from "next/server";
import { loginSchema } from "../../../../features/auth/schemas";
import { authContent } from "../../../../features/auth/content";
import {
  DEFAULT_SESSION_TTL_MS,
  REMEMBERED_SESSION_TTL_MS,
  SESSION_COOKIE,
} from "../../../../features/auth/constants";
import { AuthError } from "../../../../lib/auth/auth-service";
import { getAuthService } from "../../../../lib/auth/runtime";
import { jsonError, jsonResponse, rateLimitResponse, readJsonBody, sameOriginError, zodFields } from "../../../../lib/auth/route-utils";

export async function POST(request: NextRequest) {
  const originError = sameOriginError(request);
  if (originError) return originError;

  const parsedBody = await readJsonBody(request);
  if (!parsedBody.ok) return parsedBody.response;
  const parsed = loginSchema.safeParse(parsedBody.body);
  if (!parsed.success) {
    return jsonError(400, "VALIDATION_ERROR", authContent.errors.validationFailed, zodFields(parsed.error.issues));
  }

  const limited = rateLimitResponse(request, "login");
  if (limited) return limited;

  const auth = getAuthService();
  const previousToken = request.cookies.get(SESSION_COOKIE)?.value;
  try {
    const login = await auth.login(parsed.data);
    if (previousToken && previousToken !== login.sessionToken) auth.logout(previousToken);

    const response = jsonResponse({ user: login.user });
    const remembered = parsed.data.remember;
    const ttl = remembered ? REMEMBERED_SESSION_TTL_MS : DEFAULT_SESSION_TTL_MS;
    response.cookies.set(SESSION_COOKIE, login.sessionToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      expires: new Date(login.expiresAt),
      ...(remembered ? { maxAge: Math.floor(ttl / 1000) } : {}),
    });
    return response;
  } catch (error) {
    if (error instanceof AuthError) return jsonError(error.status, error.code, error.message);
    return jsonError(500, "LOGIN_FAILED", authContent.apiErrors.loginFailed);
  }
}
