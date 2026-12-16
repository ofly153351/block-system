import { NextRequest } from "next/server";
import { SESSION_COOKIE } from "../../../features/auth/constants";
import { authContent } from "../../../features/auth/content";
import { createManagedUserSchema } from "../../../features/auth/schemas";
import { AuthError } from "../../../lib/auth/auth-service";
import { getAuthService } from "../../../lib/auth/runtime";
import { jsonError, jsonResponse, readJsonBody, sameOriginError, zodFields } from "../../../lib/auth/route-utils";

function authorizeSuperAdmin(request: NextRequest) {
  const user = getAuthService().getCurrentUser(request.cookies.get(SESSION_COOKIE)?.value);
  if (!user) return { response: jsonError(401, "UNAUTHENTICATED", authContent.apiErrors.unauthenticated) };
  if (user.role !== "superadmin" || user.status !== "Active") {
    return { response: jsonError(403, "FORBIDDEN", authContent.apiErrors.forbidden) };
  }
  return { user };
}

export async function GET(request: NextRequest) {
  const authorization = authorizeSuperAdmin(request);
  if (authorization.response) return authorization.response;

  try {
    return jsonResponse({ users: getAuthService().listUsers() });
  } catch {
    return jsonError(500, "USER_LIST_FAILED", authContent.apiErrors.userListFailed);
  }
}

export async function POST(request: NextRequest) {
  const originError = sameOriginError(request);
  if (originError) return originError;

  const authorization = authorizeSuperAdmin(request);
  if (authorization.response) return authorization.response;

  const parsedBody = await readJsonBody(request);
  if (!parsedBody.ok) return parsedBody.response;
  const parsed = createManagedUserSchema.safeParse(parsedBody.body);
  if (!parsed.success) {
    return jsonError(400, "VALIDATION_ERROR", authContent.errors.validationFailed, zodFields(parsed.error.issues));
  }

  try {
    const user = await getAuthService().createManagedUser(parsed.data);
    return jsonResponse({ user }, 201);
  } catch (error) {
    if (error instanceof AuthError) return jsonError(error.status, error.code, error.message);
    return jsonError(500, "USER_CREATION_FAILED", authContent.apiErrors.userCreationFailed);
  }
}
