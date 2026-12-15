export type AuthRole = "General User" | "Super Admin" | "Editor" | "Viewer";
export type AuthStatus = "Active" | "Inactive";

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: AuthRole;
  status: AuthStatus;
  createdAt: number;
}

export interface AuthApiErrorBody {
  code: string;
  message: string;
  fields?: Record<string, string>;
}
