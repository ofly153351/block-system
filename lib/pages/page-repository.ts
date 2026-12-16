import Database from "better-sqlite3";
import type { AuthStatus, PagePermission, PagePublicationStatus } from "../../features/auth/types";
import type { PageListFilters, ManagedPage, PageShare, ShareCandidate, PublicPage } from "../../features/pages/types";

interface PageRow extends Record<string, unknown> {
  id: string;
  title: string;
  slug: string;
  owner_id: string;
  owner_name: string;
  publication_status: PagePublicationStatus;
  created_at: number;
  updated_at: number;
  published_at: number | null;
  permission: PagePermission | null;
}

function mapPage(row: PageRow | undefined): ManagedPage | null {
  if (!row) return null;
  return {
    id: String(row.id), title: String(row.title), slug: String(row.slug), ownerId: String(row.owner_id), ownerName: String(row.owner_name),
    publicationStatus: row.publication_status, createdAt: Number(row.created_at), updatedAt: Number(row.updated_at),
    publishedAt: row.published_at == null ? null : Number(row.published_at), permission: row.permission,
  };
}

const pageSelect = `SELECT p.*, u.name AS owner_name,
  CASE WHEN p.owner_id = @userId THEN 'OWNER'
    ELSE (SELECT ps.permission FROM page_shares ps WHERE ps.page_id = p.id AND ps.user_id = @userId)
  END AS permission
  FROM pages p JOIN users u ON u.id = p.owner_id`;

export function createPageRepository(database: Database.Database) {
  const pageById = database.prepare(`${pageSelect} WHERE p.id = @id AND p.deleted_at IS NULL`);
  const activeUser = database.prepare("SELECT id, status, deleted_at FROM users WHERE id = ?");
  const shareByUser = database.prepare("SELECT permission FROM page_shares WHERE page_id = ? AND user_id = ?");

  return {
    findPageById(id: string, userId: string) { return mapPage(pageById.get({ id, userId }) as PageRow | undefined); },
    listPages(filters: PageListFilters & { actorId: string; isSuperAdmin: boolean }) {
      const where = ["p.deleted_at IS NULL"];
      const parameters: Record<string, string | number> = { userId: filters.actorId };
      if (!filters.isSuperAdmin) {
        if (filters.view === "owned") where.push("p.owner_id = @userId");
        else if (filters.view === "shared") where.push("p.owner_id != @userId AND EXISTS (SELECT 1 FROM page_shares access WHERE access.page_id = p.id AND access.user_id = @userId)");
        else where.push("(p.owner_id = @userId OR EXISTS (SELECT 1 FROM page_shares access WHERE access.page_id = p.id AND access.user_id = @userId))");
      } else if (filters.view === "owned") where.push("p.owner_id = @userId");
      else if (filters.view === "shared") where.push("EXISTS (SELECT 1 FROM page_shares access WHERE access.page_id = p.id AND access.user_id = @userId)");
      if (filters.search) {
        where.push("(p.title LIKE @search ESCAPE '\\' OR p.slug LIKE @search ESCAPE '\\')");
        parameters.search = `%${filters.search.replace(/[\\%_]/g, "\\$&")}%`;
      }
      if (filters.isSuperAdmin && filters.ownerId !== "all") { where.push("p.owner_id = @ownerId"); parameters.ownerId = filters.ownerId; }
      if (filters.publicationStatus !== "all") { where.push("p.publication_status = @publicationStatus"); parameters.publicationStatus = filters.publicationStatus; }
      const limit = Math.min(100, Math.max(1, filters.limit));
      const rows = database.prepare(`${pageSelect} WHERE ${where.join(" AND ")} ORDER BY p.updated_at DESC, p.id LIMIT @limit OFFSET @offset`)
        .all({ ...parameters, limit: limit + 1, offset: filters.offset }) as PageRow[];
      return { rows: rows.slice(0, limit).map((row) => mapPage(row)!), hasMore: rows.length > limit };
    },
    createPage(input: { id: string; title: string; slug: string; ownerId: string; timestamp: number }) {
      database.prepare("INSERT INTO pages (id, title, slug, owner_id, publication_status, created_at, updated_at) VALUES (@id, @title, @slug, @ownerId, 'DRAFT', @timestamp, @timestamp)").run(input);
      return this.findPageById(input.id, input.ownerId)!;
    },
    updatePage(id: string, input: { title?: string; slug?: string }, timestamp: number, userId: string) {
      const assignments: string[] = [];
      const params: Record<string, string | number> = { id, timestamp };
      if (input.title !== undefined) { assignments.push("title = @title"); params.title = input.title; }
      if (input.slug !== undefined) { assignments.push("slug = @slug"); params.slug = input.slug; }
      if (!assignments.length) return this.findPageById(id, userId);
      database.prepare(`UPDATE pages SET ${assignments.join(", ")}, updated_at = @timestamp WHERE id = @id AND deleted_at IS NULL`).run(params);
      return this.findPageById(id, userId);
    },
    setPublication(id: string, published: boolean, slug: string | undefined, timestamp: number, userId: string) {
      const nextStatus: PagePublicationStatus = published ? "PUBLISHED" : "DRAFT";
      database.prepare("UPDATE pages SET publication_status = @nextStatus, published_at = @publishedAt, slug = COALESCE(@slug, slug), updated_at = @timestamp WHERE id = @id AND deleted_at IS NULL")
        .run({ id, nextStatus, publishedAt: published ? timestamp : null, slug: slug ?? null, timestamp });
      return this.findPageById(id, userId);
    },
    softDeletePage(id: string, timestamp: number) {
      database.transaction(() => {
        database.prepare("DELETE FROM page_shares WHERE page_id = ?").run(id);
        database.prepare("UPDATE pages SET deleted_at = ?, updated_at = ? WHERE id = ? AND deleted_at IS NULL").run(timestamp, timestamp, id);
      })();
    },
    findPagePermission(pageId: string, userId: string): PagePermission | null {
      const page = database.prepare("SELECT owner_id FROM pages WHERE id = ? AND deleted_at IS NULL").get(pageId) as { owner_id: string } | undefined;
      if (!page) return null;
      if (page.owner_id === userId) return "OWNER";
      const share = shareByUser.get(pageId, userId) as { permission: "EDITOR" | "VIEWER" } | undefined;
      return share?.permission ?? null;
    },
    findPublicPage(slug: string): PublicPage | null {
      const row = database.prepare("SELECT id, title, slug, published_at FROM pages WHERE slug = ? COLLATE NOCASE AND publication_status = 'PUBLISHED' AND deleted_at IS NULL")
        .get(slug) as Record<string, unknown> | undefined;
      if (!row || row.published_at == null) return null;
      return { id: String(row.id), title: String(row.title), slug: String(row.slug), publishedAt: Number(row.published_at) };
    },
    listShares(pageId: string) {
      const rows = database.prepare(`SELECT ps.page_id, ps.user_id, u.name, u.username, u.email, u.status, u.deleted_at,
        ps.permission, ps.created_at, ps.updated_at FROM page_shares ps JOIN users u ON u.id = ps.user_id
        WHERE ps.page_id = ? ORDER BY u.name COLLATE NOCASE, u.id`).all(pageId) as Record<string, unknown>[];
      return rows.map((row): PageShare => ({
        pageId: String(row.page_id), userId: String(row.user_id), name: String(row.name), username: String(row.username ?? row.name),
        email: String(row.email), status: row.deleted_at == null ? row.status as AuthStatus : "Deleted",
        permission: row.permission as "EDITOR" | "VIEWER", createdAt: Number(row.created_at), updatedAt: Number(row.updated_at),
      }));
    },
    listShareCandidates(pageId: string, ownerId: string, search: string, limit = 20) {
      const pattern = `%${search.replace(/[\\%_]/g, "\\$&")}%`;
      const rows = database.prepare(`SELECT u.id, u.name, u.username, u.email FROM users u
        WHERE u.status = 'Active' AND u.deleted_at IS NULL AND u.id != ?
          AND (u.name LIKE ? ESCAPE '\\' OR u.username LIKE ? ESCAPE '\\' OR u.email LIKE ? ESCAPE '\\')
          AND NOT EXISTS (SELECT 1 FROM page_shares ps WHERE ps.page_id = ? AND ps.user_id = u.id)
        ORDER BY u.name COLLATE NOCASE, u.id LIMIT ?`).all(ownerId, pattern, pattern, pattern, pageId, Math.min(50, Math.max(1, limit))) as Record<string, unknown>[];
      return rows.map((row): ShareCandidate => ({ id: String(row.id), name: String(row.name), username: String(row.username ?? row.name), email: String(row.email) }));
    },
    findUserForSharing(id: string) { return activeUser.get(id) as { id: string; status: AuthStatus; deleted_at: number | null } | undefined; },
    createShare(input: { pageId: string; userId: string; permission: "EDITOR" | "VIEWER"; timestamp: number }) {
      database.prepare("INSERT INTO page_shares (page_id, user_id, permission, created_at, updated_at) VALUES (@pageId, @userId, @permission, @timestamp, @timestamp)").run(input);
    },
    updateShare(pageId: string, userId: string, permission: "EDITOR" | "VIEWER", timestamp: number) {
      return database.prepare("UPDATE page_shares SET permission = ?, updated_at = ? WHERE page_id = ? AND user_id = ?").run(permission, timestamp, pageId, userId).changes > 0;
    },
    deleteShare(pageId: string, userId: string) { return database.prepare("DELETE FROM page_shares WHERE page_id = ? AND user_id = ?").run(pageId, userId).changes > 0; },
    transaction<T>(operation: () => T): T { return database.transaction(operation)(); },
  };
}

export type PageRepository = ReturnType<typeof createPageRepository>;
