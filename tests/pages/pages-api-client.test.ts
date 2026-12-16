import { afterEach, describe, expect, it, vi } from "vitest";
import { pageManagementApi } from "../../features/pages/services/pages-api";

afterEach(() => vi.unstubAllGlobals());

describe("page management API client", () => {
  it("requests stable list pages using the active filters and cursor", async () => {
    const page = { pages: [], nextOffset: 50 };
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(page), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await pageManagementApi.list({
      search: "  user guide ", ownerId: "all", publicationStatus: "PUBLISHED", view: "shared", offset: 25, limit: 25,
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/pages?search=user+guide&publicationStatus=PUBLISHED&view=shared&offset=25&limit=25",
      expect.objectContaining({ credentials: "same-origin", cache: "no-store" }),
    );
    expect(result).toEqual(page);
  });

  it("sends publication changes to the page publication resource", async () => {
    const page = { id: "page-1", title: "Guide", slug: "guide", publicationStatus: "PUBLISHED" };
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ page }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await pageManagementApi.setPublication("page-1", { published: true, slug: "guide" });

    expect(fetchMock).toHaveBeenCalledWith("/api/pages/page-1/publication", expect.objectContaining({
      method: "PATCH", body: JSON.stringify({ published: true, slug: "guide" }),
    }));
  });
});
