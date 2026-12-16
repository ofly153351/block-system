export type AuthRole = "user" | "superadmin" | "editor" | "viewer";
export type AuthStatus = "Active" | "Inactive";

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
}

export interface AuthApiErrorBody {
  code: string;
  message: string;
  fields?: Record<string, string>;
}
