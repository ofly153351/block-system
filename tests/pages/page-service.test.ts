import Database from "better-sqlite3";
import { afterEach, describe, expect, it } from "vitest";
import { createAuthRepository } from "../../lib/db/auth-repository";
import { createPageRepository } from "../../lib/pages/page-repository";
import { createPageService } from "../../lib/pages/page-service";

const databases: Database.Database[] = [];
let timestamp = 100;

function fixture() {
  const database = new Database(":memory:");
  databases.push(database);
  const auth = createAuthRepository(database);
  auth.createUser({ id: "owner", name: "Owner", username: "owner", email: "owner@example.com", passwordHash: "hash", role: "GENERAL_USER", status: "Active", createdAt: 1 });
  auth.createUser({ id: "editor", name: "Editor", username: "editor", email: "editor@example.com", passwordHash: "hash", role: "GENERAL_USER", status: "Active", createdAt: 2 });
  auth.createUser({ id: "admin", name: "Admin", username: "admin", email: "admin@example.com", passwordHash: "hash", role: "SUPER_ADMIN", status: "Active", createdAt: 3 });
  const pages = createPageRepository(database);
  const service = createPageService(pages, { now: () => ++timestamp, idFactory: () => `page-${timestamp}` });
  return { auth, pages, service };
}

afterEach(() => {
  for (const database of databases.splice(0)) database.close();
});

describe("page service", () => {
  it("creates owned pages and only lists owned or explicitly shared pages to general users", () => {
    const { service } = fixture();
    const page = service.create({ actorId: "owner", title: "Getting Started" });
    service.create({ actorId: "admin", title: "Admin Private" });
    service.share({ pageId: page.id, actorId: "owner", isSuperAdmin: false, userId: "editor", permission: "VIEWER" });

    expect(page).toMatchObject({ title: "Getting Started", slug: "getting-started", ownerId: "owner", permission: "OWNER" });
    expect(service.list({ actorId: "editor", isSuperAdmin: false }).pages.map(({ id }) => id)).toEqual([page.id]);
    expect(service.list({ actorId: "editor", isSuperAdmin: false, view: "owned" }).pages).toEqual([]);
    expect(service.list({ actorId: "editor", isSuperAdmin: false, view: "shared" }).pages[0].permission).toBe("VIEWER");
    expect(service.list({ actorId: "admin", isSuperAdmin: true }).pages).toHaveLength(2);
    expect(service.get({ pageId: page.id, actorId: "admin", isSuperAdmin: true }).permission).toBeNull();
  });

  it("allows page metadata management to owners and admins but never grants admins content permission", () => {
    const { service } = fixture();
    const page = service.create({ actorId: "owner", title: "Draft" });

    expect(service.update({ pageId: page.id, actorId: "admin", isSuperAdmin: true, input: { title: "Renamed" } }).title).toBe("Renamed");
    expect(service.getPagePermission({ pageId: page.id, actorId: "admin" })).toBeNull();
    expect(() => service.update({ pageId: page.id, actorId: "editor", isSuperAdmin: false, input: { title: "Nope" } })).toThrowError(expect.objectContaining({ status: 404 }));
  });

  it("changes and revokes explicit shares and immediately removes access", () => {
    const { service } = fixture();
    const page = service.create({ actorId: "owner", title: "Shared" });
    service.share({ pageId: page.id, actorId: "owner", isSuperAdmin: false, userId: "editor", permission: "EDITOR" });
    service.updateShare({ pageId: page.id, actorId: "owner", isSuperAdmin: false, userId: "editor", permission: "VIEWER" });
    expect(service.getPagePermission({ pageId: page.id, actorId: "editor" })).toBe("VIEWER");
    service.revokeShare({ pageId: page.id, actorId: "owner", isSuperAdmin: false, userId: "editor" });
    expect(service.getPagePermission({ pageId: page.id, actorId: "editor" })).toBeNull();
    expect(() => service.get({ pageId: page.id, actorId: "editor", isSuperAdmin: false })).toThrowError(expect.objectContaining({ status: 404 }));
  });

  it("publishes by unique slug and returns only published, non-deleted metadata publicly", () => {
    const { service } = fixture();
    const page = service.create({ actorId: "owner", title: "Public Guide" });
    expect(service.getPublic("public-guide")).toBeNull();
    service.setPublication({ pageId: page.id, actorId: "owner", isSuperAdmin: false, published: true });
    expect(service.getPublic("public-guide")).toEqual({ id: page.id, title: "Public Guide", slug: "public-guide", publishedAt: expect.any(Number) });
    service.setPublication({ pageId: page.id, actorId: "owner", isSuperAdmin: false, published: false });
    expect(service.getPublic("public-guide")).toBeNull();
  });

  it("rejects duplicate slugs and prevents editors from sharing or publishing", () => {
    const { service } = fixture();
    const first = service.create({ actorId: "owner", title: "First", slug: "same-slug" });
    service.share({ pageId: first.id, actorId: "owner", isSuperAdmin: false, userId: "editor", permission: "EDITOR" });
    service.create({ actorId: "owner", title: "Second" });
    expect(() => service.create({ actorId: "admin", title: "Duplicate", slug: "same-slug" })).toThrowError(expect.objectContaining({ status: 409 }));
    expect(() => service.share({ pageId: first.id, actorId: "editor", isSuperAdmin: false, userId: "admin", permission: "VIEWER" })).toThrowError(expect.objectContaining({ status: 404 }));
    expect(() => service.setPublication({ pageId: first.id, actorId: "editor", isSuperAdmin: false, published: true })).toThrowError(expect.objectContaining({ status: 404 }));
    expect(() => service.share({ pageId: first.id, actorId: "owner", isSuperAdmin: false, userId: "owner", permission: "VIEWER" })).toThrowError(expect.objectContaining({ status: 400 }));
  });

  it("deletes pages and collaborators transactionally while freeing the slug", () => {
    const { pages, service } = fixture();
    const page = service.create({ actorId: "owner", title: "Delete Me" });
    service.share({ pageId: page.id, actorId: "owner", isSuperAdmin: false, userId: "editor", permission: "VIEWER" });
    service.delete({ pageId: page.id, actorId: "admin", isSuperAdmin: true });
    expect(service.getPublic("delete-me")).toBeNull();
    expect(pages.listShares(page.id)).toEqual([]);
    expect(service.create({ actorId: "owner", title: "Replacement", slug: "delete-me" }).slug).toBe("delete-me");
  });
});
