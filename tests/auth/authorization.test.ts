import { describe, expect, it } from "vitest";
import { isActiveSuperAdmin } from "../../lib/auth/authorization";

describe("system authorization", () => {
  it("grants system management only to active Super Admin accounts", () => {
    expect(isActiveSuperAdmin({ role: "SUPER_ADMIN", status: "Active" })).toBe(true);
    expect(isActiveSuperAdmin({ role: "SUPER_ADMIN", status: "Inactive" })).toBe(false);
    expect(isActiveSuperAdmin({ role: "GENERAL_USER", status: "Active" })).toBe(false);
  });
});
