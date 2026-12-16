import { randomUUID } from "node:crypto";
import { pagesContent } from "../../features/pages/content";
import { pageCreateSchema, pageShareSchema, pageShareUpdateSchema, pageUpdateSchema } from "../../features/pages/schemas";
import type { ManagedPage, PageListFilters, PageListResult, PagePermission, PageShare, PublicPage, ShareCandidate } from "../../features/pages/types";
import type { PageRepository } from "./page-repository";

export class PageServiceError extends Error {
  constructor(message: string, readonly status: number, readonly code: string, readonly fields?: Record<string, string>) {
    super(message); this.name = "PageServiceError";
  }
}

export interface PageServiceOptions { now?: () => number; idFactory?: () => string }

function normalizeSlug(value: string) {
  return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "").slice(0, 180).replace(/-+$/g, "") || "page";
}

function isUniqueConstraint(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error && error.code === "SQLITE_CONSTRAINT_UNIQUE";
}

export function createPageService(repository: PageRepository, options: PageServiceOptions = {}) {
  const now = options.now ?? Date.now;
  const idFactory = options.idFactory ?? randomUUID;

  function requirePage(pageId: string, actorId: string): ManagedPage {
    const page = repository.findPageById(pageId, actorId);
    if (!page) throw new PageServiceError(pagesContent.loadFailed, 404, "PAGE_NOT_FOUND");
    return page;
  }

  function requireManager(pageId: string, actorId: string, isSuperAdmin: boolean) {
    const page = requirePage(pageId, actorId);
    if (!isSuperAdmin && page.ownerId !== actorId) throw new PageServiceError(pagesContent.loadFailed, 404, "PAGE_NOT_FOUND");
    return page;
  }

  return {
    list(input: Partial<PageListFilters> & { actorId: string; isSuperAdmin: boolean }): PageListResult {
      const filters: PageListFilters = {
        search: input.search ?? "", ownerId: input.ownerId ?? "all", publicationStatus: input.publicationStatus ?? "all",
        view: input.view ?? "all", offset: Math.max(0, input.offset ?? 0), limit: Math.min(100, Math.max(1, input.limit ?? 25)),
      };
      const result = repository.listPages({ ...filters, actorId: input.actorId, isSuperAdmin: input.isSuperAdmin });
      return { pages: result.rows, nextOffset: result.hasMore ? filters.offset + filters.limit : null };
    },
    create(input: { actorId: string; title: string; slug?: string }): ManagedPage {
      const parsed = pageCreateSchema.safeParse({ title: input.title, ...(input.slug === undefined ? {} : { slug: input.slug }) });
      if (!parsed.success) throw new PageServiceError(pagesContent.invalidForm, 400, "VALIDATION_ERROR", Object.fromEntries(parsed.error.issues.map((issue) => [String(issue.path[0] ?? "form"), issue.message])));
      const slug = parsed.data.slug ?? normalizeSlug(parsed.data.title);
      try { return repository.createPage({ id: idFactory(), title: parsed.data.title, slug, ownerId: input.actorId, timestamp: now() }); }
      catch (error) {
        if (isUniqueConstraint(error)) throw new PageServiceError(pagesContent.duplicateSlug, 409, "SLUG_EXISTS", { slug: pagesContent.duplicateSlug });
        throw error;
      }
    },
    get(input: { pageId: string; actorId: string; isSuperAdmin: boolean }): ManagedPage {
      const page = requirePage(input.pageId, input.actorId);
      if (!input.isSuperAdmin && page.permission === null) throw new PageServiceError(pagesContent.loadFailed, 404, "PAGE_NOT_FOUND");
      return page;
    },
    update(input: { pageId: string; actorId: string; isSuperAdmin: boolean; input: unknown }): ManagedPage {
      const page = requireManager(input.pageId, input.actorId, input.isSuperAdmin);
      const parsed = pageUpdateSchema.safeParse(input.input);
      if (!parsed.success) throw new PageServiceError(pagesContent.invalidForm, 400, "VALIDATION_ERROR", Object.fromEntries(parsed.error.issues.map((issue) => [String(issue.path[0] ?? "form"), issue.message])));
      try { return repository.updatePage(page.id, parsed.data, now(), input.actorId)!; }
      catch (error) {
        if (isUniqueConstraint(error)) throw new PageServiceError(pagesContent.duplicateSlug, 409, "SLUG_EXISTS", { slug: pagesContent.duplicateSlug });
        throw error;
      }
    },
    delete(input: { pageId: string; actorId: string; isSuperAdmin: boolean }) {
      const page = requireManager(input.pageId, input.actorId, input.isSuperAdmin);
      repository.softDeletePage(page.id, now());
    },
    getPagePermission(input: { pageId: string; actorId: string }): PagePermission | null {
      return repository.findPagePermission(input.pageId, input.actorId);
    },
    listShares(input: { pageId: string; actorId: string; isSuperAdmin: boolean }): PageShare[] {
      const page = requireManager(input.pageId, input.actorId, input.isSuperAdmin);
      return repository.listShares(page.id);
    },
    listShareCandidates(input: { pageId: string; actorId: string; isSuperAdmin: boolean; search: string }): ShareCandidate[] {
      const page = requireManager(input.pageId, input.actorId, input.isSuperAdmin);
      return repository.listShareCandidates(page.id, page.ownerId, input.search);
    },
    share(input: { pageId: string; actorId: string; isSuperAdmin: boolean; userId: string; permission: string }): PageShare[] {
      const page = requireManager(input.pageId, input.actorId, input.isSuperAdmin);
      const parsed = pageShareSchema.safeParse({ userId: input.userId, permission: input.permission });
      if (!parsed.success) throw new PageServiceError(pagesContent.invalidForm, 400, "VALIDATION_ERROR");
      if (parsed.data.userId === page.ownerId) throw new PageServiceError(pagesContent.userRequired, 400, "OWNER_SELF_SHARE");
      const user = repository.findUserForSharing(parsed.data.userId);
      if (!user || user.status !== "Active" || user.deleted_at !== null) throw new PageServiceError(pagesContent.userRequired, 404, "USER_NOT_FOUND");
      try { repository.createShare({ pageId: page.id, userId: parsed.data.userId, permission: parsed.data.permission, timestamp: now() }); }
      catch (error) {
        if (isUniqueConstraint(error)) throw new PageServiceError(pagesContent.shareFailed, 409, "SHARE_EXISTS");
        throw error;
      }
      return repository.listShares(page.id);
    },
    updateShare(input: { pageId: string; actorId: string; isSuperAdmin: boolean; userId: string; permission: string }): PageShare[] {
      const page = requireManager(input.pageId, input.actorId, input.isSuperAdmin);
      const parsed = pageShareUpdateSchema.safeParse({ permission: input.permission });
      if (!parsed.success) throw new PageServiceError(pagesContent.invalidForm, 400, "VALIDATION_ERROR");
      if (!repository.updateShare(page.id, input.userId, parsed.data.permission, now())) throw new PageServiceError(pagesContent.shareFailed, 404, "SHARE_NOT_FOUND");
      return repository.listShares(page.id);
    },
    revokeShare(input: { pageId: string; actorId: string; isSuperAdmin: boolean; userId: string }): PageShare[] {
      const page = requireManager(input.pageId, input.actorId, input.isSuperAdmin);
      if (!repository.deleteShare(page.id, input.userId)) throw new PageServiceError(pagesContent.shareFailed, 404, "SHARE_NOT_FOUND");
      return repository.listShares(page.id);
    },
    setPublication(input: { pageId: string; actorId: string; isSuperAdmin: boolean; published: boolean; slug?: string }): ManagedPage {
      const page = requireManager(input.pageId, input.actorId, input.isSuperAdmin);
      if (input.slug !== undefined && !pageCreateSchema.shape.slug.safeParse(input.slug).success)
        throw new PageServiceError(pagesContent.invalidForm, 400, "VALIDATION_ERROR", { slug: pagesContent.slugRequired });
      try { return repository.setPublication(page.id, input.published, input.slug, now(), input.actorId)!; }
      catch (error) {
        if (isUniqueConstraint(error)) throw new PageServiceError(pagesContent.duplicateSlug, 409, "SLUG_EXISTS", { slug: pagesContent.duplicateSlug });
        throw error;
      }
    },
    getPublic(slug: string): PublicPage | null { return repository.findPublicPage(slug); },
  };
}

export function canViewPageContent(permission: PagePermission | null) { return permission === "OWNER" || permission === "EDITOR" || permission === "VIEWER"; }
export function canEditPageContent(permission: PagePermission | null) { return permission === "OWNER" || permission === "EDITOR"; }
