import type { CreateManagedUserInput } from "../../auth/schemas";
import type { UpdateManagedUserInput } from "../../auth/schemas";
import { authContent } from "../../auth/content";
import type { ManagedWorkspaceUser, UserDirectoryFilters, UserDirectoryPage, UserManagementApiErrorBody } from "../types";

export class UserManagementApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string,
    readonly fields?: Record<string, string>,
  ) {
    super(message);
    this.name = "UserManagementApiError";
  }
}

async function requestUsers<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    const headers = new Headers(init?.headers);
    if (init?.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
    response = await fetch(path, {
      ...init,
      credentials: "same-origin",
      cache: "no-store",
      headers,
    });
  } catch {
    throw new UserManagementApiError(authContent.apiErrors.networkError, 0, "NETWORK_ERROR");
  }

  let payload: { users?: ManagedWorkspaceUser[]; user?: ManagedWorkspaceUser; error?: UserManagementApiErrorBody } | undefined;
  try {
    payload = await response.json();
  } catch {
    throw new UserManagementApiError(authContent.apiErrors.invalidResponse, response.status, "INVALID_RESPONSE");
  }

  if (!response.ok) {
    throw new UserManagementApiError(
      payload?.error?.message ?? authContent.apiErrors.requestFailed,
      response.status,
      payload?.error?.code ?? "REQUEST_FAILED",
      payload?.error?.fields,
    );
  }
  return payload as T;
}

export const userManagementApi = {
  async list(filters: UserDirectoryFilters): Promise<UserDirectoryPage> {
    const params = new URLSearchParams();
    if (filters.search.trim()) params.set("search", filters.search.trim());
    if (filters.role !== "all") params.set("role", filters.role);
    if (filters.status !== "all") params.set("status", filters.status);
    params.set("offset", String(filters.offset));
    params.set("limit", String(filters.limit));
    const payload = await requestUsers<UserDirectoryPage>(`/api/users?${params.toString()}`);
    if (!Array.isArray(payload.users) || !(payload.nextOffset === null || Number.isInteger(payload.nextOffset))) {
      throw new UserManagementApiError(authContent.apiErrors.invalidResponse, 200, "INVALID_RESPONSE");
    }
    return payload;
  },
  async create(input: CreateManagedUserInput): Promise<ManagedWorkspaceUser> {
    const payload = await requestUsers<{ user?: ManagedWorkspaceUser }>("/api/users", {
      method: "POST",
      body: JSON.stringify(input),
    });
    if (!payload.user) {
      throw new UserManagementApiError(authContent.apiErrors.invalidResponse, 200, "INVALID_RESPONSE");
    }
    return payload.user;
  },
  async update(id: string, input: UpdateManagedUserInput): Promise<ManagedWorkspaceUser> {
    const payload = await requestUsers<{ user?: ManagedWorkspaceUser }>(`/api/users/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(input),
    });
    if (!payload.user) throw new UserManagementApiError(authContent.apiErrors.invalidResponse, 200, "INVALID_RESPONSE");
    return payload.user;
  },
  async delete(id: string): Promise<ManagedWorkspaceUser> {
    const payload = await requestUsers<{ user?: ManagedWorkspaceUser }>(`/api/users/${encodeURIComponent(id)}`, { method: "DELETE" });
    if (!payload.user) throw new UserManagementApiError(authContent.apiErrors.invalidResponse, 200, "INVALID_RESPONSE");
    return payload.user;
  },
};
