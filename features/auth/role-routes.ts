import type { AuthRole } from "./types";

const pageSlugByRole: Record<AuthRole, string> = {
  user: "user",
  superadmin: "admin",
  editor: "editor",
  viewer: "viewer",
};

const roleByPageSlug: Record<string, AuthRole> = {
  user: "user",
  admin: "superadmin",
  superadmin: "superadmin",
  editor: "editor",
  viewer: "viewer",
};

export function authRoleFromPagesSlug(slug: string): AuthRole | undefined {
  return roleByPageSlug[slug];
}

export function rolePagesPath(role: AuthRole): string {
  return `/${pageSlugByRole[role]}/pages`;
}
