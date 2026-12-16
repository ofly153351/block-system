import { afterEach, describe, expect, it, vi } from "vitest";
import { authApi } from "../../features/auth/services/auth-api";

afterEach(() => vi.unstubAllGlobals());

describe("auth API response validation", () => {
  it("rejects login responses without a canonical account role", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ user: {
      id: "user-1", name: "Riley", email: "riley@example.com", status: "Active", createdAt: 1,
    } }), { status: 200, headers: { "Content-Type": "application/json" } })));

    await expect(authApi.login({ identifier: "riley@example.com", password: "secure-pass-9", remember: false }))
      .rejects.toMatchObject({ code: "INVALID_RESPONSE" });
  });
});
