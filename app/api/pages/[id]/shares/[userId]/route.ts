import { NextRequest } from "next/server";
import { authContent } from "../../../../../../features/auth/content";
import { pagesContent } from "../../../../../../features/pages/content";
import { pageShareUpdateSchema } from "../../../../../../features/pages/schemas";
import { jsonError, jsonResponse, readJsonBody, zodFields } from "../../../../../../lib/auth/route-utils";
import { getPageActor, pageErrorResponse, pageWriteOriginError } from "../../../../../../lib/pages/route-utils";
import { PageServiceError } from "../../../../../../lib/pages/page-service";
import { getPageService } from "../../../../../../lib/pages/runtime";

type ShareRouteContext = { params: Promise<{ id: string; userId: string }> };

export async function PATCH(request: NextRequest, { params }: ShareRouteContext) {
  const originError = pageWriteOriginError(request);
  if (originError) return originError;
  const actor = getPageActor(request);
  if (actor.response) return actor.response;
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  const parsed = pageShareUpdateSchema.safeParse(body.body);
  if (!parsed.success) return jsonError(400, "VALIDATION_ERROR", authContent.errors.validationFailed, zodFields(parsed.error.issues));

  try {
    const { id, userId } = await params;
    const shares = getPageService().updateShare({ pageId: id, actorId: actor.actorId, isSuperAdmin: actor.isSuperAdmin, userId, permission: parsed.data.permission });
    return jsonResponse({ shares });
  } catch (error) {
    if (error instanceof PageServiceError) return pageErrorResponse(error);
    return jsonError(500, "PAGE_SHARE_FAILED", pagesContent.shareFailed);
  }
}

export async function DELETE(request: NextRequest, { params }: ShareRouteContext) {
  const originError = pageWriteOriginError(request);
  if (originError) return originError;
  const actor = getPageActor(request);
  if (actor.response) return actor.response;
  try {
    const { id, userId } = await params;
    const shares = getPageService().revokeShare({ pageId: id, actorId: actor.actorId, isSuperAdmin: actor.isSuperAdmin, userId });
    return jsonResponse({ shares });
  } catch (error) {
    if (error instanceof PageServiceError) return pageErrorResponse(error);
    return jsonError(500, "PAGE_SHARE_FAILED", pagesContent.shareFailed);
  }
}
