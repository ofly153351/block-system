import type { AuthRole, AuthStatus, PagePermission, PagePublicationStatus } from "../auth/types";

export type { PagePermission, PagePublicationStatus };

export type PageListView = "all" | "owned" | "shared";
export type PageOwnerFilter = string | "all";
export type PagePublicationFilter = PagePublicationStatus | "all";

export interface PageListFilters {
  search: string;
  ownerId: PageOwnerFilter;
  publicationStatus: PagePublicationFilter;
  view: PageListView;
  offset: number;
  limit: number;
}

export interface ManagedPage {
  id: string;
  title: string;
  slug: string;
  ownerId: string;
  ownerName: string;
  publicationStatus: PagePublicationStatus;
  createdAt: number;
  updatedAt: number;
  publishedAt: number | null;
  permission: PagePermission | null;
}

export interface PageListResult {
  pages: ManagedPage[];
  nextOffset: number | null;
}

export interface PageShare {
  pageId: string;
  userId: string;
  name: string;
  username: string;
  email: string;
  status: AuthStatus;
  permission: Exclude<PagePermission, "OWNER">;
  createdAt: number;
  updatedAt: number;
}

export interface ShareCandidate {
  id: string;
  name: string;
  username: string;
  email: string;
}

export interface PublicPage {
  id: string;
  title: string;
  slug: string;
  publishedAt: number;
}

export interface PageApiErrorBody {
  code: string;
  message: string;
  fields?: Record<string, string>;
}

export interface PageCreateValues {
  title: string;
  slug?: string;
}

export interface PageUpdateValues {
  title?: string;
  slug?: string;
}

export interface PageShareValues {
  userId: string;
  permission: Exclude<PagePermission, "OWNER">;
}

export interface PageShareUpdateValues {
  permission: Exclude<PagePermission, "OWNER">;
}

export interface PagePublicationValues {
  published: boolean;
  slug?: string;
}

export interface PageActor {
  id: string;
  role: AuthRole;
}
