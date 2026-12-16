import { NextRequest } from "next/server";
import { pagesContent } from "../../../../features/pages/content";
import { jsonError, jsonResponse } from "../../../../lib/auth/route-utils";
import { getPageService } from "../../../../lib/pages/runtime";

type PublicPageRouteContext = { params: Promise<{ slug: string }> };

export async function GET(_request: NextRequest, { params }: PublicPageRouteContext) {
  try {
    const { slug } = await params;
    const page = getPageService().getPublic(slug);
    if (!page) return jsonError(404, "PAGE_NOT_FOUND", pagesContent.publicUnavailable);
    return jsonResponse({ page });
  } catch {
    return jsonError(500, "PUBLIC_PAGE_FAILED", pagesContent.publicUnavailable);
  }
}
