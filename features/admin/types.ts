import type { CreateManagedUserInput } from "../auth/schemas";
import type { AuthRole, AuthStatus, AuthUser } from "../auth/types";

export type UserManagementFormValues = CreateManagedUserInput;

export type ManagedWorkspaceUser = AuthUser;

export type UserDirectoryRoleFilter = AuthRole | "all";
export type UserDirectoryStatusFilter = AuthStatus | "all";

export interface UserDirectoryFilters {
  search: string;
  role: UserDirectoryRoleFilter;
  status: UserDirectoryStatusFilter;
  offset: number;
  limit: number;
}

export interface UserDirectoryPage {
  users: ManagedWorkspaceUser[];
  nextOffset: number | null;
}

export type ManagedUserEditValues = Pick<ManagedWorkspaceUser, "name" | "username" | "email" | "role">;

export interface UserManagementApiErrorBody {
  code: string;
  message: string;
  fields?: Record<string, string>;
}
