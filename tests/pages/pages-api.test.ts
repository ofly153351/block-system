import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { NextRequest, type NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

type PagesHandler = (request: NextRequest) => Promise<NextResponse>;
type PageItemHandler = (request: NextRequest, context: { params: Promise<{ id: string }> }) => Promise<NextResponse>;
type ShareItemHandler = (request: NextRequest, context: { params: Promise<{ id: string; userId: string }> }) => Promise<NextResponse>;
type PublicPageHandler = (request: NextRequest, context: { params: Promise<{ slug: string }> }) => Promise<NextResponse>;
let pagesGet: PagesHandler;
let pagesPost: PagesHandler;
let candidatesGet: PageItemHandler;
let sharesGet: PageItemHandler;
let sharesPost: PageItemHandler;
let sharePatch: ShareItemHandler;
let shareDelete: ShareItemHandler;
let publicationPatch: PageItemHandler;
let publicPageGet: PublicPageHandler;
let pageGet: PageItemHandler;
let pagePatch: PageItemHandler;
let pageDelete: PageItemHandler;
let ownerCookie: string;
let editorCookie: string;
let database: import("better-sqlite3").Database;
let testDirectory: string;

const headers = { origin: "http://localhost:3000", "content-type": "application/json" };

function request(path: string, method: string, body?: unknown, cookie?: string, origin = headers.origin) {
  return new NextRequest(`http://localhost:3000${path}`, {
    method,
    headers: { ...headers, origin, ...(cookie ? { cookie } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

describe("page collection API", () => {
  beforeAll(async () => {
    testDirectory = mkdtempSync(join(process.cwd(), ".page-api-test-"));
    vi.stubEnv("AUTH_DATABASE_PATH", join(testDirectory, "auth.sqlite"));
    vi.stubEnv("AUTH_JWT_SECRET", "page-api-test-secret-with-at-least-32-bytes");

    const { getAuthDatabase } = await import("../../lib/db/connection");
    const { createAuthRepository } = await import("../../lib/db/auth-repository");
    const { getAuthService } = await import("../../lib/auth/runtime");
    database = getAuthDatabase();
    const repository = createAuthRepository(database);
    repository.createUser({
      id: "page-owner",
      name: "Page Owner",
      username: "page-owner",
      email: "owner@example.com",
      passwordHash: bcrypt.hashSync("secure-pass-9", 4),
      role: "GENERAL_USER",
      status: "Active",
      createdAt: 1,
    });
    repository.createUser({
      id: "page-editor",
      name: "Page Editor",
      username: "page-editor",
      email: "editor@example.com",
      passwordHash: bcrypt.hashSync("secure-pass-9", 4),
      role: "GENERAL_USER",
      status: "Active",
      createdAt: 2,
    });
    const authService = getAuthService();
    const ownerLogin = await authService.login({ identifier: "page-owner", password: "secure-pass-9", remember: false });
    const editorLogin = await authService.login({ identifier: "page-editor", password: "secure-pass-9", remember: false });
    ownerCookie = `block_system_session=${ownerLogin.sessionToken}`;
    editorCookie = `block_system_session=${editorLogin.sessionToken}`;
    const routes = await import("../../app/api/pages/route");
    pagesGet = routes.GET;
    pagesPost = routes.POST;
    const itemRoutes = await import("../../app/api/pages/[id]/route");
    pageGet = itemRoutes.GET;
    pagePatch = itemRoutes.PATCH;
    pageDelete = itemRoutes.DELETE;
    candidatesGet = (await import("../../app/api/pages/[id]/share-candidates/route")).GET;
    const sharesRoutes = await import("../../app/api/pages/[id]/shares/route");
    sharesGet = sharesRoutes.GET;
    sharesPost = sharesRoutes.POST;
    const shareItemRoutes = await import("../../app/api/pages/[id]/shares/[userId]/route");
    sharePatch = shareItemRoutes.PATCH;
    shareDelete = shareItemRoutes.DELETE;
    publicationPatch = (await import("../../app/api/pages/[id]/publication/route")).PATCH;
    publicPageGet = (await import("../../app/api/public/[slug]/route")).GET;
  });

  afterAll(() => {
    database?.close();
    vi.unstubAllEnvs();
    if (testDirectory) rmSync(testDirectory, { recursive: true, force: true });
  });

  it("creates a page for an authenticated user and lists only that user's pages", async () => {
    const unauthorized = await pagesGet(request("/api/pages", "GET"));
    const created = await pagesPost(request("/api/pages", "POST", { title: "My First Page" }, ownerCookie));
    const createdBody = await created.json();
    const listed = await pagesGet(request("/api/pages?view=owned&offset=0&limit=10", "GET", undefined, ownerCookie));
    const listedBody = await listed.json();

    expect(unauthorized.status).toBe(401);
    expect(created.status).toBe(201);
    expect(createdBody.page).toMatchObject({
      title: "My First Page",
      slug: "my-first-page",
      ownerId: "page-owner",
      ownerName: "Page Owner",
      permission: "OWNER",
      publicationStatus: "DRAFT",
    });
    expect(listed.status).toBe(200);
    expect(listedBody.pages).toEqual([createdBody.page]);
    expect(listedBody.nextOffset).toBeNull();
  });

  it("rejects malformed page list queries and cross-origin page creation", async () => {
    const invalid = await pagesGet(request("/api/pages?limit=1000", "GET", undefined, ownerCookie));
    const crossOrigin = await pagesPost(request("/api/pages", "POST", { title: "Blocked" }, ownerCookie, "https://attacker.example"));

    expect(invalid.status).toBe(400);
    expect(crossOrigin.status).toBe(403);
  });

  it("allows owners to rename and delete a page, then returns not found", async () => {
    const created = await pagesPost(request("/api/pages", "POST", { title: "Editable" }, ownerCookie));
    const page = (await created.json()).page as { id: string };
    const context = { params: Promise.resolve({ id: page.id }) };
    const updated = await pagePatch(request(`/api/pages/${page.id}`, "PATCH", { title: "Renamed" }, ownerCookie), context);
    const read = await pageGet(request(`/api/pages/${page.id}`, "GET", undefined, ownerCookie), context);
    const deleted = await pageDelete(request(`/api/pages/${page.id}`, "DELETE", undefined, ownerCookie), context);
    const missing = await pageGet(request(`/api/pages/${page.id}`, "GET", undefined, ownerCookie), context);

    expect(updated.status).toBe(200);
    expect((await updated.json()).page.title).toBe("Renamed");
    expect(read.status).toBe(200);
    expect((await read.json()).page.permission).toBe("OWNER");
    expect(deleted.status).toBe(200);
    expect(missing.status).toBe(404);
  });

  it("manages explicit shares, publication, and public metadata without granting admins implicit content access", async () => {
    const created = await pagesPost(request("/api/pages", "POST", { title: "Shared Guide" }, ownerCookie));
    const page = (await created.json()).page as { id: string; slug: string };
    const pageContext = { params: Promise.resolve({ id: page.id }) };
    const userContext = { params: Promise.resolve({ id: page.id, userId: "page-editor" }) };
    const candidates = await candidatesGet(request(`/api/pages/${page.id}/share-candidates?search=Editor`, "GET", undefined, ownerCookie), pageContext);
    const shared = await sharesPost(request(`/api/pages/${page.id}/shares`, "POST", { userId: "page-editor", permission: "EDITOR" }, ownerCookie), pageContext);
    const shares = await sharesGet(request(`/api/pages/${page.id}/shares`, "GET", undefined, ownerCookie), pageContext);
    const editorPage = await pageGet(request(`/api/pages/${page.id}`, "GET", undefined, editorCookie), pageContext);
    const changed = await sharePatch(request(`/api/pages/${page.id}/shares/page-editor`, "PATCH", { permission: "VIEWER" }, ownerCookie), userContext);
    const viewerPage = await pageGet(request(`/api/pages/${page.id}`, "GET", undefined, editorCookie), pageContext);
    const published = await publicationPatch(request(`/api/pages/${page.id}/publication`, "PATCH", { published: true }, ownerCookie), pageContext);
    const publicPage = await publicPageGet(request(`/api/public/${page.slug}`, "GET"), { params: Promise.resolve({ slug: page.slug }) });
    const publicBody = await publicPage.json();
    const revoked = await shareDelete(request(`/api/pages/${page.id}/shares/page-editor`, "DELETE", undefined, ownerCookie), userContext);
    const deniedAfterRevoke = await pageGet(request(`/api/pages/${page.id}`, "GET", undefined, editorCookie), pageContext);

    expect(candidates.status).toBe(200);
    expect((await candidates.json()).candidates).toEqual([expect.objectContaining({ id: "page-editor", email: "editor@example.com" })]);
    expect(shared.status).toBe(201);
    expect((await shares.json()).shares).toEqual([expect.objectContaining({ userId: "page-editor", permission: "EDITOR" })]);
    expect((await editorPage.json()).page.permission).toBe("EDITOR");
    expect(changed.status).toBe(200);
    expect((await viewerPage.json()).page.permission).toBe("VIEWER");
    expect(published.status).toBe(200);
    expect(publicPage.status).toBe(200);
    expect(publicBody.page).toMatchObject({ title: "Shared Guide", slug: page.slug });
    expect(JSON.stringify(publicBody)).not.toContain("owner@example.com");
    expect(revoked.status).toBe(200);
    expect(deniedAfterRevoke.status).toBe(404);

  });
});
