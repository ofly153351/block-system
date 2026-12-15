import { NextRequest, NextResponse } from "next/server";
import { describe, expect, it } from "vitest";
import { SESSION_COOKIE } from "../../features/auth/constants";
import { proxy } from "../../proxy";

describe("protected route proxy", () => {
  it("redirects unauthenticated workspace routes to sign-in", () => {
    const response = proxy(new NextRequest("http://localhost:3000/pages"));

    expect(response).toBeInstanceOf(NextResponse);
    expect(response?.headers.get("location")).toBe("http://localhost:3000/login");
  });

  it("redirects unauthenticated role-based page routes to sign-in", () => {
    const response = proxy(new NextRequest("http://localhost:3000/admin/pages"));

    expect(response?.headers.get("location")).toBe("http://localhost:3000/login");
  });

  it("allows requests carrying the auth session cookie through to server validation", () => {
    const request = new NextRequest("http://localhost:3000/admin/users", {
      headers: { cookie: `${SESSION_COOKIE}=opaque-session-token` },
    });

    const response = proxy(request);

    expect(response?.headers.get("location")).toBeNull();
    expect(response?.headers.get("x-middleware-next")).toBe("1");
  });
});
