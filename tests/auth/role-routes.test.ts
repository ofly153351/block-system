import { describe, expect, it } from "vitest";
import { authRoleFromPagesSlug, rolePagesPath } from "../../features/auth/role-routes";

describe("role-based page routes", () => {
  it("maps account roles to the canonical workspace routes", () => {
    expect(rolePagesPath("SUPER_ADMIN")).toBe("/admin/pages");
    expect(rolePagesPath("GENERAL_USER")).toBe("/pages");
  });

  it("maps legacy route slugs to canonical account roles without authorizing by slug", () => {
    expect(authRoleFromPagesSlug("admin")).toBe("SUPER_ADMIN");
    expect(authRoleFromPagesSlug("superadmin")).toBe("SUPER_ADMIN");
    expect(authRoleFromPagesSlug("user")).toBe("GENERAL_USER");
    expect(authRoleFromPagesSlug("editor")).toBe("GENERAL_USER");
    expect(authRoleFromPagesSlug("viewer")).toBe("GENERAL_USER");
    expect(authRoleFromPagesSlug("unknown")).toBeUndefined();
  });
});
