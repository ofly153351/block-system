import { NextRequest } from "next/server";
import { SESSION_COOKIE } from "../../features/auth/constants";
import { authContent } from "../../features/auth/content";
import { pagesContent } from "../../features/pages/content";
import { isActiveSuperAdmin } from "../auth/authorization";
import { getAuthService } from "../auth/runtime";
import { jsonError, sameOriginError } from "../auth/route-utils";
import { PageServiceError } from "./page-service";

export function getPageActor(request: NextRequest) {
  const user = getAuthService().getCurrentUser(request.cookies.get(SESSION_COOKIE)?.value);
  if (!user) return { response: jsonError(401, "UNAUTHENTICATED", authContent.apiErrors.unauthenticated) };
  return { actorId: user.id, isSuperAdmin: isActiveSuperAdmin(user) };
}

export function pageWriteOriginError(request: NextRequest) { return sameOriginError(request); }

export function pageErrorResponse(error: unknown) {
  if (error instanceof PageServiceError) return jsonError(error.status, error.code, error.message, error.fields);
  return jsonError(500, "PAGE_REQUEST_FAILED", pagesContent.loadFailed);
}
