import { NextRequest } from "next/server";
import { SESSION_COOKIE } from "../../../features/auth/constants";
import { authContent } from "../../../features/auth/content";
import { createManagedUserSchema } from "../../../features/auth/schemas";
import type { AuthRole } from "../../../features/auth/types";
import { isActiveSuperAdmin } from "../../../lib/auth/authorization";
import { AuthError } from "../../../lib/auth/auth-service";
import { getAuthService } from "../../../lib/auth/runtime";
import { jsonError, jsonResponse, readJsonBody, sameOriginError, zodFields } from "../../../lib/auth/route-utils";

function authorizeSuperAdmin(request: NextRequest) {
  const user = getAuthService().getCurrentUser(request.cookies.get(SESSION_COOKIE)?.value);
  if (!user) return { response: jsonError(401, "UNAUTHENTICATED", authContent.apiErrors.unauthenticated) };
  if (!isActiveSuperAdmin(user)) {
    return { response: jsonError(403, "FORBIDDEN", authContent.apiErrors.forbidden) };
  }
  return { user };
}

export async function GET(request: NextRequest) {
  const authorization = authorizeSuperAdmin(request);
  if (authorization.response) return authorization.response;

  try {
    const params = request.nextUrl.searchParams;
    const search = params.get("search")?.trim();
    const roleValue = params.get("role");
    const statusValue = params.get("status");
    const offsetValue = params.get("offset");
    const limitValue = params.get("limit");
    const offset = offsetValue === null ? 0 : Number(offsetValue);
    const limit = limitValue === null ? 25 : Number(limitValue);
    if (
      (search !== undefined && search.length > 100) ||
      (roleValue !== null && roleValue !== "GENERAL_USER" && roleValue !== "SUPER_ADMIN") ||
      (statusValue !== null && statusValue !== "Active" && statusValue !== "Inactive" && statusValue !== "Deleted") ||
      !Number.isInteger(offset) || offset < 0 || !Number.isInteger(limit) || limit < 1 || limit > 100
    ) {
      return jsonError(400, "VALIDATION_ERROR", authContent.errors.validationFailed);
    }
    const result = getAuthService().listUsers({
      ...(search ? { search } : {}),
      ...(roleValue ? { role: roleValue as AuthRole } : {}),
      ...(statusValue ? { status: statusValue as "Active" | "Inactive" | "Deleted" } : {}),
      offset,
      limit,
    });
    return jsonResponse(result);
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
