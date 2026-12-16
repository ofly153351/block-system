import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthUser } from "../../features/auth/types";

const mocks = vi.hoisted(() => ({
  cookieValue: undefined as string | undefined,
  user: undefined as AuthUser | undefined,
  redirect: vi.fn((destination: string): never => { throw new Error(`NEXT_REDIRECT:${destination}`); }),
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => mocks.cookieValue ? { value: mocks.cookieValue } : undefined }),
}));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("next/server", () => ({ connection: vi.fn(async () => undefined) }));
vi.mock("../../lib/auth/runtime", () => ({
  getAuthService: () => ({ getCurrentUser: (token: string | undefined) => token === "valid-token" ? mocks.user ?? null : null }),
}));

import { getServerAuthUser, requireServerAuthUser, requireSuperAdmin } from "../../lib/auth/server";
import { connection } from "next/server";

const activeUser: AuthUser = {
  id: "user-1",
  name: "Riley Editor",
  username: "riley.editor",
  email: "riley@example.com",
  role: "viewer",
  status: "Active",
  createdAt: 1,
};

beforeEach(() => {
  mocks.cookieValue = undefined;
  mocks.user = activeUser;
  mocks.redirect.mockClear();
});

describe("server-side authorization", () => {
  it("reads the session cookie and validates the token through the auth service", async () => {
    mocks.cookieValue = "valid-token";

    await expect(getServerAuthUser()).resolves.toEqual(activeUser);
    expect(connection).toHaveBeenCalledOnce();
  });

  it("redirects when the server does not validate a session", async () => {
    await expect(requireServerAuthUser()).rejects.toThrow("NEXT_REDIRECT:/login");
  });

  it("denies non-admin roles access to user management", () => {
    expect(() => requireSuperAdmin(activeUser)).toThrow("NEXT_REDIRECT:/viewer/pages");
  });

  it("denies inactive super admins access to user management", () => {
    const inactiveAdmin = { ...activeUser, role: "superadmin" as const, status: "Inactive" as const };
    expect(() => requireSuperAdmin(inactiveAdmin)).toThrow("NEXT_REDIRECT:/login");
  });
});
