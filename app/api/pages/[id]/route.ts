import { NextRequest } from "next/server";
import { authContent } from "../../../../features/auth/content";
import { pageUpdateSchema } from "../../../../features/pages/schemas";
import { pagesContent } from "../../../../features/pages/content";
import { jsonError, jsonResponse, readJsonBody, zodFields } from "../../../../lib/auth/route-utils";
import { getPageActor, pageErrorResponse, pageWriteOriginError } from "../../../../lib/pages/route-utils";
import { PageServiceError } from "../../../../lib/pages/page-service";
import { getPageService } from "../../../../lib/pages/runtime";

type PageRouteContext = { params: Promise<{ id: string }> };

export async function GET(request: NextRequest, { params }: PageRouteContext) {
  const actor = getPageActor(request);
  if (actor.response) return actor.response;

  try {
    const { id } = await params;
    const page = getPageService().get({ pageId: id, actorId: actor.actorId, isSuperAdmin: actor.isSuperAdmin });
    return jsonResponse({ page });
  } catch (error) {
    return pageErrorResponse(error);
  }
}

export async function PATCH(request: NextRequest, { params }: PageRouteContext) {
  const originError = pageWriteOriginError(request);
  if (originError) return originError;
  const actor = getPageActor(request);
  if (actor.response) return actor.response;

  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  const parsed = pageUpdateSchema.safeParse(body.body);
  if (!parsed.success) {
    return jsonError(400, "VALIDATION_ERROR", authContent.errors.validationFailed, zodFields(parsed.error.issues));
  }

  try {
    const { id } = await params;
    const page = getPageService().update({ pageId: id, actorId: actor.actorId, isSuperAdmin: actor.isSuperAdmin, input: parsed.data });
    return jsonResponse({ page });
  } catch (error) {
    if (error instanceof PageServiceError) return pageErrorResponse(error);
    return jsonError(500, "PAGE_UPDATE_FAILED", pagesContent.updateFailed);
  }
}

export async function DELETE(request: NextRequest, { params }: PageRouteContext) {
  const originError = pageWriteOriginError(request);
  if (originError) return originError;
  const actor = getPageActor(request);
  if (actor.response) return actor.response;

  try {
    const { id } = await params;
    getPageService().delete({ pageId: id, actorId: actor.actorId, isSuperAdmin: actor.isSuperAdmin });
    return jsonResponse({ deleted: true });
  } catch (error) {
    if (error instanceof PageServiceError) return pageErrorResponse(error);
    return jsonError(500, "PAGE_DELETE_FAILED", pagesContent.deleteFailed);
  }
}
