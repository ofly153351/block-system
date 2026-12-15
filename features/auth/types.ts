export type AuthRole = "General User" | "Super Admin" | "Editor" | "Viewer";
export type AuthStatus = "Active" | "Inactive";

export type AuthFormValues = {
  name: string;
  email: string;
  password: string;
  confirmPassword: string;
  termsAccepted: boolean;
  remember: boolean;
};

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
