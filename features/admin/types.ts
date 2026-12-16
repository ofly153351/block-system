import type { CreateManagedUserInput } from "../auth/schemas";
import type { AuthUser } from "../auth/types";

export type UserManagementFormValues = CreateManagedUserInput;

export type ManagedWorkspaceUser = AuthUser;

export interface UserManagementApiErrorBody {
  code: string;
  message: string;
  fields?: Record<string, string>;
}
