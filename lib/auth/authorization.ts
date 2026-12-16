import type { AuthRole, AuthStatus } from "../../features/auth/types";

export function isActiveSuperAdmin(user: { role: AuthRole; status: AuthStatus } | null | undefined): boolean {
  return user?.role === "SUPER_ADMIN" && user.status === "Active";
}
