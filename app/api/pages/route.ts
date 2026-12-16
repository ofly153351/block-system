import { NextRequest } from "next/server";
import { authContent } from "../../../features/auth/content";
import { pageCreateSchema, pageListQuerySchema } from "../../../features/pages/schemas";
import { pagesContent } from "../../../features/pages/content";
import { getPageActor, pageErrorResponse, pageWriteOriginError } from "../../../lib/pages/route-utils";
import { PageServiceError } from "../../../lib/pages/page-service";
import { getPageService } from "../../../lib/pages/runtime";
import { jsonError, jsonResponse, readJsonBody, zodFields } from "../../../lib/auth/route-utils";

export async function GET(request: NextRequest) {
  const actor = getPageActor(request);
  if (actor.response) return actor.response;

  const query = Object.fromEntries(request.nextUrl.searchParams.entries());
  const parsed = pageListQuerySchema.safeParse(query);
  if (!parsed.success) {
    return jsonError(400, "VALIDATION_ERROR", authContent.errors.validationFailed, zodFields(parsed.error.issues));
  }

  try {
    const result = getPageService().list({ ...parsed.data, actorId: actor.actorId, isSuperAdmin: actor.isSuperAdmin });
    return jsonResponse(result);
  } catch (error) {
    return pageErrorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  const originError = pageWriteOriginError(request);
  if (originError) return originError;
  const actor = getPageActor(request);
  if (actor.response) return actor.response;

  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  const parsed = pageCreateSchema.safeParse(body.body);
  if (!parsed.success) {
    return jsonError(400, "VALIDATION_ERROR", authContent.errors.validationFailed, zodFields(parsed.error.issues));
  }

  try {
    const page = getPageService().create({ actorId: actor.actorId, ...parsed.data });
    return jsonResponse({ page }, 201);
  } catch (error) {
    if (error instanceof PageServiceError) return pageErrorResponse(error);
    return jsonError(500, "PAGE_CREATE_FAILED", pagesContent.createFailed);
  }
}
