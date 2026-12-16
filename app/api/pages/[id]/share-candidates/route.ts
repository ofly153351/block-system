import { NextRequest } from "next/server";
import { authContent } from "../../../../../features/auth/content";
import { shareSearchQuerySchema } from "../../../../../features/pages/schemas";
import { jsonError, jsonResponse, zodFields } from "../../../../../lib/auth/route-utils";
import { getPageActor, pageErrorResponse } from "../../../../../lib/pages/route-utils";
import { getPageService } from "../../../../../lib/pages/runtime";

type PageRouteContext = { params: Promise<{ id: string }> };

export async function GET(request: NextRequest, { params }: PageRouteContext) {
  const actor = getPageActor(request);
  if (actor.response) return actor.response;
  const parsed = shareSearchQuerySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams.entries()));
  if (!parsed.success) {
    return jsonError(400, "VALIDATION_ERROR", authContent.errors.validationFailed, zodFields(parsed.error.issues));
  }

  try {
    const { id } = await params;
    const candidates = getPageService().listShareCandidates({ pageId: id, actorId: actor.actorId, isSuperAdmin: actor.isSuperAdmin, search: parsed.data.search });
    return jsonResponse({ candidates });
  } catch (error) {
    return pageErrorResponse(error);
  }
}
