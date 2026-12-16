import { NextRequest } from "next/server";
import { SESSION_COOKIE } from "../../../../features/auth/constants";
import { authContent } from "../../../../features/auth/content";
import { updateManagedUserSchema } from "../../../../features/auth/schemas";
import { isActiveSuperAdmin } from "../../../../lib/auth/authorization";
import { AuthError } from "../../../../lib/auth/auth-service";
import { getAuthService } from "../../../../lib/auth/runtime";
import { jsonError, jsonResponse, readJsonBody, sameOriginError, zodFields } from "../../../../lib/auth/route-utils";

type UserRouteContext = { params: Promise<{ id: string }> };

function authorizeSuperAdmin(request: NextRequest) {
  const user = getAuthService().getCurrentUser(request.cookies.get(SESSION_COOKIE)?.value);
  if (!user) return { response: jsonError(401, "UNAUTHENTICATED", authContent.apiErrors.unauthenticated) };
  if (!isActiveSuperAdmin(user)) {
    return { response: jsonError(403, "FORBIDDEN", authContent.apiErrors.forbidden) };
  }
  return { user };
}

export async function PATCH(request: NextRequest, { params }: UserRouteContext) {
  const originError = sameOriginError(request);
  if (originError) return originError;
  const authorization = authorizeSuperAdmin(request);
  if (authorization.response) return authorization.response;

  const parsedBody = await readJsonBody(request);
  if (!parsedBody.ok) return parsedBody.response;
  const parsed = updateManagedUserSchema.safeParse(parsedBody.body);
  if (!parsed.success) {
    return jsonError(400, "VALIDATION_ERROR", authContent.errors.validationFailed, zodFields(parsed.error.issues));
  }

  try {
    const { id } = await params;
    const user = getAuthService().updateManagedUser(id, parsed.data);
    return jsonResponse({ user });
  } catch (error) {
    if (error instanceof AuthError) return jsonError(error.status, error.code, error.message);
    return jsonError(500, "USER_UPDATE_FAILED", authContent.apiErrors.userUpdateFailed);
  }
}

export async function DELETE(request: NextRequest, { params }: UserRouteContext) {
  const originError = sameOriginError(request);
  if (originError) return originError;
  const authorization = authorizeSuperAdmin(request);
  if (authorization.response) return authorization.response;

  try {
    const { id } = await params;
    const user = getAuthService().deleteManagedUser(id);
    return jsonResponse({ user });
  } catch (error) {
    if (error instanceof AuthError) return jsonError(error.status, error.code, error.message);
    return jsonError(500, "USER_DELETION_FAILED", authContent.apiErrors.userDeletionFailed);
  }
}
