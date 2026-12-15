import { describe, expect, it } from "vitest";
import { authRoleFromPagesSlug, rolePagesPath } from "../../features/auth/role-routes";

describe("role-based page routes", () => {
  it("builds the pages URL from the authenticated role", () => {
    expect(rolePagesPath("superadmin")).toBe("/admin/pages");
    expect(rolePagesPath("user")).toBe("/user/pages");
    expect(rolePagesPath("editor")).toBe("/editor/pages");
    expect(rolePagesPath("viewer")).toBe("/viewer/pages");
  });

  it("resolves admin as the public slug for the superadmin role", () => {
    expect(authRoleFromPagesSlug("admin")).toBe("superadmin");
    expect(authRoleFromPagesSlug("superadmin")).toBe("superadmin");
    expect(authRoleFromPagesSlug("unknown")).toBeUndefined();
  });
});
