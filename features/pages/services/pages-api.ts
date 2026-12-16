import { pagesContent } from "../content";
import type {
  ManagedPage,
  PageApiErrorBody,
  PageCreateValues,
  PageListFilters,
  PageListResult,
  PagePublicationValues,
  PageShare,
  PageShareUpdateValues,
  PageShareValues,
  PageUpdateValues,
  PublicPage,
  ShareCandidate,
} from "../types";

export class PageManagementApiError extends Error {
  constructor(message: string, readonly status: number, readonly code: string, readonly fields?: Record<string, string>) {
    super(message);
    this.name = "PageManagementApiError";
  }
}

async function requestPages<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    const headers = new Headers(init?.headers);
    if (init?.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
    response = await fetch(path, { ...init, credentials: "same-origin", cache: "no-store", headers });
  } catch {
    throw new PageManagementApiError(pagesContent.loadFailed, 0, "NETWORK_ERROR");
  }

  let payload: { page?: ManagedPage | PublicPage; pages?: ManagedPage[]; shares?: PageShare[]; candidates?: ShareCandidate[]; nextOffset?: number | null; error?: PageApiErrorBody };
  try {
    payload = await response.json();
  } catch {
    throw new PageManagementApiError(pagesContent.loadFailed, response.status, "INVALID_RESPONSE");
  }
  if (!response.ok) {
    throw new PageManagementApiError(
      payload.error?.message ?? pagesContent.loadFailed,
      response.status,
      payload.error?.code ?? "REQUEST_FAILED",
      payload.error?.fields,
    );
  }
  return payload as T;
}

function pageFromPayload(payload: { page?: ManagedPage }): ManagedPage {
  if (!payload.page) throw new PageManagementApiError(pagesContent.loadFailed, 200, "INVALID_RESPONSE");
  return payload.page;
}

export const pageManagementApi = {
  async list(filters: PageListFilters): Promise<PageListResult> {
    const params = new URLSearchParams();
    if (filters.search.trim()) params.set("search", filters.search.trim());
    if (filters.ownerId !== "all") params.set("ownerId", filters.ownerId);
    if (filters.publicationStatus !== "all") params.set("publicationStatus", filters.publicationStatus);
    if (filters.view !== "all") params.set("view", filters.view);
    params.set("offset", String(filters.offset));
    params.set("limit", String(filters.limit));
    const payload = await requestPages<PageListResult>(`/api/pages?${params.toString()}`);
    if (!Array.isArray(payload.pages) || !(payload.nextOffset === null || Number.isInteger(payload.nextOffset))) {
      throw new PageManagementApiError(pagesContent.loadFailed, 200, "INVALID_RESPONSE");
    }
    return payload;
  },
  async create(input: PageCreateValues): Promise<ManagedPage> {
    return pageFromPayload(await requestPages<{ page?: ManagedPage }>("/api/pages", { method: "POST", body: JSON.stringify(input) }));
  },
  async get(id: string): Promise<ManagedPage> {
    return pageFromPayload(await requestPages<{ page?: ManagedPage }>(`/api/pages/${encodeURIComponent(id)}`));
  },
  async update(id: string, input: PageUpdateValues): Promise<ManagedPage> {
    return pageFromPayload(await requestPages<{ page?: ManagedPage }>(`/api/pages/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(input) }));
  },
  async delete(id: string): Promise<void> {
    await requestPages<{ deleted: boolean }>(`/api/pages/${encodeURIComponent(id)}`, { method: "DELETE" });
  },
  async shareCandidates(id: string, search: string): Promise<ShareCandidate[]> {
    const params = new URLSearchParams();
    if (search.trim()) params.set("search", search.trim());
    const payload = await requestPages<{ candidates?: ShareCandidate[] }>(`/api/pages/${encodeURIComponent(id)}/share-candidates?${params.toString()}`);
    if (!Array.isArray(payload.candidates)) throw new PageManagementApiError(pagesContent.loadFailed, 200, "INVALID_RESPONSE");
    return payload.candidates;
  },
  async shares(id: string): Promise<PageShare[]> {
    const payload = await requestPages<{ shares?: PageShare[] }>(`/api/pages/${encodeURIComponent(id)}/shares`);
    if (!Array.isArray(payload.shares)) throw new PageManagementApiError(pagesContent.loadFailed, 200, "INVALID_RESPONSE");
    return payload.shares;
  },
  async share(id: string, input: PageShareValues): Promise<PageShare[]> {
    const payload = await requestPages<{ shares?: PageShare[] }>(`/api/pages/${encodeURIComponent(id)}/shares`, { method: "POST", body: JSON.stringify(input) });
    if (!Array.isArray(payload.shares)) throw new PageManagementApiError(pagesContent.shareFailed, 200, "INVALID_RESPONSE");
    return payload.shares;
  },
  async updateShare(id: string, userId: string, input: PageShareUpdateValues): Promise<PageShare[]> {
    const payload = await requestPages<{ shares?: PageShare[] }>(`/api/pages/${encodeURIComponent(id)}/shares/${encodeURIComponent(userId)}`, { method: "PATCH", body: JSON.stringify(input) });
    if (!Array.isArray(payload.shares)) throw new PageManagementApiError(pagesContent.shareFailed, 200, "INVALID_RESPONSE");
    return payload.shares;
  },
  async revokeShare(id: string, userId: string): Promise<PageShare[]> {
    const payload = await requestPages<{ shares?: PageShare[] }>(`/api/pages/${encodeURIComponent(id)}/shares/${encodeURIComponent(userId)}`, { method: "DELETE" });
    if (!Array.isArray(payload.shares)) throw new PageManagementApiError(pagesContent.shareFailed, 200, "INVALID_RESPONSE");
    return payload.shares;
  },
  async setPublication(id: string, input: PagePublicationValues): Promise<ManagedPage> {
    return pageFromPayload(await requestPages<{ page?: ManagedPage }>(`/api/pages/${encodeURIComponent(id)}/publication`, { method: "PATCH", body: JSON.stringify(input) }));
  },
  async getPublic(slug: string): Promise<PublicPage> {
    const payload = await requestPages<{ page?: PublicPage }>(`/api/public/${encodeURIComponent(slug)}`);
    if (!payload.page) throw new PageManagementApiError(pagesContent.publicUnavailable, 404, "PAGE_NOT_FOUND");
    return payload.page;
  },
};
