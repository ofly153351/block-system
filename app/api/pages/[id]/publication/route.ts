import { NextRequest } from "next/server";
import { authContent } from "../../../../../features/auth/content";
import { pagesContent } from "../../../../../features/pages/content";
import { publicationSchema } from "../../../../../features/pages/schemas";
import { jsonError, jsonResponse, readJsonBody, zodFields } from "../../../../../lib/auth/route-utils";
import { getPageActor, pageErrorResponse, pageWriteOriginError } from "../../../../../lib/pages/route-utils";
import { PageServiceError } from "../../../../../lib/pages/page-service";
import { getPageService } from "../../../../../lib/pages/runtime";

type PageRouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: NextRequest, { params }: PageRouteContext) {
  const originError = pageWriteOriginError(request);
  if (originError) return originError;
  const actor = getPageActor(request);
  if (actor.response) return actor.response;
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  const parsed = publicationSchema.safeParse(body.body);
  if (!parsed.success) return jsonError(400, "VALIDATION_ERROR", authContent.errors.validationFailed, zodFields(parsed.error.issues));

  try {
    const { id } = await params;
    const page = getPageService().setPublication({ pageId: id, actorId: actor.actorId, isSuperAdmin: actor.isSuperAdmin, ...parsed.data });
    return jsonResponse({ page });
  } catch (error) {
    if (error instanceof PageServiceError) return pageErrorResponse(error);
    return jsonError(500, "PAGE_PUBLICATION_FAILED", pagesContent.publicationFailed);
  }
}
