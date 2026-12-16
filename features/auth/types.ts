export type AuthRole = "GENERAL_USER" | "SUPER_ADMIN";
export type AuthStatus = "Active" | "Inactive" | "Deleted";
export type PagePermission = "OWNER" | "EDITOR" | "VIEWER";
export type PagePublicationStatus = "DRAFT" | "PUBLISHED";

export type AuthFormValues = {
  name: string;
  email: string;
  identifier: string;
  password: string;
  confirmPassword: string;
  termsAccepted: boolean;
  remember: boolean;
};

export interface AuthUser {
  id: string;
  name: string;
  username: string;
  email: string;
  role: AuthRole;
  status: AuthStatus;
  createdAt: number;
  deletedAt?: number | null;
}

export interface AuthApiErrorBody {
  code: string;
  message: string;
  fields?: Record<string, string>;
}
