import type { AuthRole } from "./types";

const pagePathByRole: Record<AuthRole, string> = {
  GENERAL_USER: "/pages",
  SUPER_ADMIN: "/admin/pages",
};

const roleByLegacyPagesSlug: Record<string, AuthRole> = {
  user: "GENERAL_USER",
  editor: "GENERAL_USER",
  viewer: "GENERAL_USER",
  admin: "SUPER_ADMIN",
  superadmin: "SUPER_ADMIN",
};

export function authRoleFromPagesSlug(slug: string): AuthRole | undefined {
  return roleByLegacyPagesSlug[slug];
}

export function rolePagesPath(role: AuthRole): string {
  return pagePathByRole[role];
}
