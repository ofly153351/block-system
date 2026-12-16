import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { SESSION_COOKIE } from "../../features/auth/constants";

type Handler = (request: NextRequest) => Promise<NextResponse>;
type UserItemHandler = (request: NextRequest, context: { params: Promise<{ id: string }> }) => Promise<NextResponse>;
let registerPost: Handler;
let loginPost: Handler;
let currentUserGet: Handler;
let logoutPost: Handler;
let usersGet: Handler;
let usersPost: Handler;
let usersPatch: UserItemHandler;
let usersDelete: UserItemHandler;
let database: import("better-sqlite3").Database;

const sameOrigin = { origin: "http://localhost:3000", "content-type": "application/json", "x-real-ip": "198.51.100.22" };

function request(path: string, method: string, body?: unknown, headers: Record<string, string> = sameOrigin) {
  return new NextRequest(`http://localhost:3000${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

beforeAll(async () => {
  process.env.AUTH_DATABASE_PATH = ":memory:";
  vi.stubEnv("AUTH_JWT_SECRET", "test-jwt-secret-with-more-than-thirty-two-bytes");
  const registerRoute = await import("../../app/api/auth/register/route");
  const loginRoute = await import("../../app/api/auth/login/route");
  const meRoute = await import("../../app/api/auth/me/route");
  const logoutRoute = await import("../../app/api/auth/logout/route");
  const usersRoute = await import("../../app/api/users/route");
  const userItemRoute = await import("../../app/api/users/[id]/route");
  const { getAuthDatabase } = await import("../../lib/db/connection");
  registerPost = registerRoute.POST;
  loginPost = loginRoute.POST;
  currentUserGet = meRoute.GET;
  logoutPost = logoutRoute.POST;
  usersGet = usersRoute.GET;
  usersPost = usersRoute.POST;
  usersPatch = userItemRoute.PATCH;
  usersDelete = userItemRoute.DELETE;
  database = getAuthDatabase();
});

describe("authentication route handlers", () => {
  it("registers an active user without returning the password hash", async () => {
    const response = await registerPost(request("/api/auth/register", "POST", {
      name: "Riley Editor",
      email: "RILEY@example.com",
      password: "secure-pass-9",
      termsAccepted: true,
    }));
    const body = await response.json();

    expect(response.status).toBe(201);
    expect(body.user).toMatchObject({ name: "Riley Editor", email: "riley@example.com", role: "GENERAL_USER", status: "Active" });
    expect(body.user).not.toHaveProperty("passwordHash");
    const storedPassword = database.prepare("SELECT password_hash FROM users WHERE email = ?").get("riley@example.com") as { password_hash: string };
    expect(bcrypt.getRounds(storedPassword.password_hash)).toBeGreaterThanOrEqual(10);
  }, 20_000);

  it("allows only Super Admins to create users and lists the created username and email", async () => {
    const unauthenticatedDirectory = await usersGet(request("/api/users", "GET"));
    await registerPost(request("/api/auth/register", "POST", {
      name: "Riley Editor",
      email: "riley@example.com",
      password: "secure-pass-9",
      termsAccepted: true,
    }));
    const regularLogin = await loginPost(request("/api/auth/login", "POST", {
      identifier: "riley@example.com",
      password: "secure-pass-9",
      remember: false,
    }));
    const regularToken = regularLogin.cookies.get(SESSION_COOKIE)!.value;
    const payload = {
      name: "Priya Nair",
      username: "Priya.Nair",
      email: "PRIYA@example.com",
      password: "secure-pass-9",
      role: "GENERAL_USER",
      status: "Active",
    };
    const denied = await usersPost(request("/api/users", "POST", payload, {
      ...sameOrigin,
      cookie: `${SESSION_COOKIE}=${regularToken}`,
    }));
    const regularDirectory = await usersGet(request("/api/users", "GET", undefined, {
      cookie: `${SESSION_COOKIE}=${regularToken}`,
    }));
    const adminId = database.prepare("SELECT id FROM users WHERE email = ?").get("riley@example.com") as { id: string };
    database.prepare("UPDATE users SET role = 'SUPER_ADMIN' WHERE id = ?").run(adminId.id);

    const invalidPasswordResponse = await usersPost(request("/api/users", "POST", {
      ...payload,
      password: "password123",
    }, {
      ...sameOrigin,
      cookie: `${SESSION_COOKIE}=${regularToken}`,
    }));
    const invalidPasswordBody = await invalidPasswordResponse.json();
    const createdResponse = await usersPost(request("/api/users", "POST", payload, {
      ...sameOrigin,
      cookie: `${SESSION_COOKIE}=${regularToken}`,
    }));
    const createdBody = await createdResponse.json();
    const listedResponse = await usersGet(request("/api/users?search=priya&role=GENERAL_USER&status=Active&limit=1", "GET", undefined, {
      cookie: `${SESSION_COOKIE}=${regularToken}`,
    }));
    const listedBody = await listedResponse.json();

    expect(unauthenticatedDirectory.status).toBe(401);
    expect(denied.status).toBe(403);
    expect(regularDirectory.status).toBe(403);
    expect(invalidPasswordResponse.status).toBe(400);
    expect(invalidPasswordBody.error.fields.password).toBe("Password must contain at least one symbol.");
    expect(createdResponse.status).toBe(201);
    expect(createdBody.user).toMatchObject({ name: "Priya Nair", username: "priya.nair", email: "priya@example.com", role: "GENERAL_USER", status: "Active" });
    expect(createdBody.user).not.toHaveProperty("passwordHash");
    expect(listedResponse.status).toBe(200);
    expect(listedBody.users).toEqual([expect.objectContaining({ username: "priya.nair", email: "priya@example.com" })]);
    expect(listedBody.nextOffset).toBeNull();
  }, 20_000);

  it("updates and soft-deletes accounts, invalidates sessions, and protects the last Super Admin", async () => {
    await registerPost(request("/api/auth/register", "POST", {
      name: "Route Admin", email: "route-admin@example.com", password: "secure-pass-9", termsAccepted: true,
    }));
    const adminId = database.prepare("SELECT id FROM users WHERE email = ?").get("route-admin@example.com") as { id: string };
    database.prepare("UPDATE users SET role = 'GENERAL_USER' WHERE role = 'SUPER_ADMIN'").run();
    database.prepare("UPDATE users SET role = 'SUPER_ADMIN' WHERE id = ?").run(adminId.id);
    const adminLogin = await loginPost(request("/api/auth/login", "POST", {
      identifier: "route-admin@example.com", password: "secure-pass-9", remember: false,
    }));
    const adminCookie = `${SESSION_COOKIE}=${adminLogin.cookies.get(SESSION_COOKIE)!.value}`;
    const created = await usersPost(request("/api/users", "POST", {
      name: "Managed Member", username: "managed.member", email: "managed@example.com",
      password: "secure-pass-9", role: "GENERAL_USER", status: "Active",
    }, { ...sameOrigin, cookie: adminCookie }));
    const member = (await created.json()).user as { id: string };
    const memberLogin = await loginPost(request("/api/auth/login", "POST", {
      identifier: "managed@example.com", password: "secure-pass-9", remember: false,
    }));
    const memberCookie = `${SESSION_COOKIE}=${memberLogin.cookies.get(SESSION_COOKIE)!.value}`;

    const updated = await usersPatch(request(`/api/users/${member.id}`, "PATCH", { status: "Inactive" }, { ...sameOrigin, cookie: adminCookie }), {
      params: Promise.resolve({ id: member.id }),
    });
    const invalidated = await currentUserGet(request("/api/auth/me", "GET", undefined, { cookie: memberCookie }));
    const lastAdmin = await usersPatch(request(`/api/users/${adminId.id}`, "PATCH", { status: "Inactive" }, { ...sameOrigin, cookie: adminCookie }), {
      params: Promise.resolve({ id: adminId.id }),
    });
    const deleted = await usersDelete(request(`/api/users/${member.id}`, "DELETE", undefined, { ...sameOrigin, cookie: adminCookie }), {
      params: Promise.resolve({ id: member.id }),
    });
    const deletedBody = await deleted.json();

    expect(updated.status).toBe(200);
    expect((await updated.json()).user.status).toBe("Inactive");
    expect(invalidated.status).toBe(401);
    expect(lastAdmin.status).toBe(409);
    expect(deleted.status).toBe(200);
    expect(deletedBody.user.status).toBe("Deleted");
    expect(database.prepare("SELECT deleted_at FROM users WHERE id = ?").get(member.id)).toMatchObject({ deleted_at: expect.any(Number) });
  }, 20_000);

  it("rejects privileged role assignment and cross-origin registration", async () => {
    const roleResponse = await registerPost(request("/api/auth/register", "POST", {
      name: "Admin",
      email: "attacker@example.com",
      password: "secure-pass-9",
      role: "superadmin",
    }));
    const csrfResponse = await registerPost(request("/api/auth/register", "POST", {
      name: "Attacker",
      email: "attacker2@example.com",
      password: "secure-pass-9",
    }, { ...sameOrigin, origin: "https://attacker.example" }));

    expect(roleResponse.status).toBe(400);
    expect(csrfResponse.status).toBe(403);
  });

  it("rejects registration when the workspace terms were not accepted", async () => {
    const response = await registerPost(request("/api/auth/register", "POST", {
      name: "Riley",
      email: "terms-missing@example.com",
      password: "secure-pass-9",
    }));

    expect(response.status).toBe(400);
    expect((await response.json()).error.fields.termsAccepted).toBeTruthy();
  });

  it("stops reading streamed request bodies as soon as they exceed the size limit", async () => {
    let pulls = 0;
    let cancelled = false;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        pulls += 1;
        controller.enqueue(new Uint8Array(pulls === 1 ? 16 * 1024 + 1 : 1));
        if (pulls > 1) controller.close();
      },
      cancel() {
        cancelled = true;
      },
    }, { highWaterMark: 0 });
    const streamedRequest = new NextRequest("http://localhost:3000/api/auth/register", {
      method: "POST",
      headers: sameOrigin,
      body,
      duplex: "half",
    } as ConstructorParameters<typeof NextRequest>[1]);

    const response = await registerPost(streamedRequest);

    expect(response.status).toBe(413);
    expect(pulls).toBe(1);
    expect(cancelled).toBe(true);
  });

  it("sets secure HttpOnly session cookies and returns no raw session token", async () => {
    vi.stubEnv("NODE_ENV", "production");
    try {
      const response = await loginPost(request("/api/auth/login", "POST", {
        identifier: "riley@example.com",
        password: "secure-pass-9",
        remember: true,
      }));
      const cookie = response.cookies.get(SESSION_COOKIE);
      const body = await response.json();

      expect(response.status).toBe(200);
      expect(cookie?.httpOnly).toBe(true);
      expect(cookie?.secure).toBe(true);
      expect(cookie?.sameSite).toBe("lax");
      expect(cookie?.path).toBe("/");
      expect(cookie?.maxAge).toBe(14 * 24 * 60 * 60);
      expect(cookie?.value.split(".")).toHaveLength(3);
      expect(body).not.toHaveProperty("sessionToken");
      expect(JSON.stringify(body)).not.toContain(cookie?.value);
    } finally {
      vi.unstubAllEnvs();
      vi.stubEnv("AUTH_JWT_SECRET", "test-jwt-secret-with-more-than-thirty-two-bytes");
    }
  });

  it("expires a non-remembered cookie with the server session", async () => {
    const response = await loginPost(request("/api/auth/login", "POST", {
      identifier: "riley@example.com",
      password: "secure-pass-9",
      remember: false,
    }));
    const cookie = response.cookies.get(SESSION_COOKIE);

    expect(cookie?.expires).toBeInstanceOf(Date);
    expect(new Date(cookie?.expires ?? 0).getTime()).toBeGreaterThan(Date.now());
    expect(cookie?.maxAge).toBeUndefined();
  });

  it("clears the JWT cookie on logout while the signed token remains valid until expiry", async () => {
    await registerPost(request("/api/auth/register", "POST", {
      name: "Stateless User",
      email: "stateless@example.com",
      password: "secure-pass-9",
      termsAccepted: true,
    }));
    const login = await loginPost(request("/api/auth/login", "POST", {
      identifier: "stateless@example.com",
      password: "secure-pass-9",
      remember: false,
    }));
    const token = login.cookies.get(SESSION_COOKIE)!.value;
    const me = await currentUserGet(request("/api/auth/me", "GET", undefined, { cookie: `${SESSION_COOKIE}=${token}` }));
    const meBody = await me.json();
    const logout = await logoutPost(request("/api/auth/logout", "POST", undefined, { ...sameOrigin, cookie: `${SESSION_COOKIE}=${token}` }));
    const afterLogout = await currentUserGet(request("/api/auth/me", "GET", undefined, { cookie: `${SESSION_COOKIE}=${token}` }));

    expect(me.status).toBe(200);
    expect(meBody.user.email).toBe("stateless@example.com");
    expect(meBody.user).not.toHaveProperty("passwordHash");
    expect(logout.status).toBe(200);
    expect(logout.cookies.get(SESSION_COOKIE)?.maxAge).toBe(0);
    expect(afterLogout.status).toBe(200);
  });

  it("returns the same generic login error for existing and missing accounts", async () => {
    const existing = await loginPost(request("/api/auth/login", "POST", { identifier: "riley@example.com", password: "bad-password-0" }));
    const missing = await loginPost(request("/api/auth/login", "POST", { identifier: "absent@example.com", password: "bad-password-0" }));

    expect(existing.status).toBe(401);
    expect(missing.status).toBe(401);
    expect(await existing.json()).toEqual(await missing.json());
  });

  it("returns 401 when the current-user session is absent", async () => {
    const response = await currentUserGet(request("/api/auth/me", "GET"));
    expect(response.status).toBe(401);
  });

  it("rate-limits repeated login attempts from the same client address", async () => {
    await registerPost(request("/api/auth/register", "POST", {
      name: "Rate Limit User",
      email: "rate-limit@example.com",
      password: "secure-pass-9",
      termsAccepted: true,
    }, { ...sameOrigin, "x-real-ip": "203.0.113.202" }));
    database.prepare("UPDATE users SET password_hash = ? WHERE email = ?")
      .run(bcrypt.hashSync("different-pass-9", 4), "rate-limit@example.com");
    const headers = { ...sameOrigin, "x-real-ip": "203.0.113.201" };
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const response = await loginPost(request("/api/auth/login", "POST", {
        identifier: "rate-limit@example.com",
        password: "invalid-pass-9",
      }, headers));
      expect(response.status).toBe(401);
    }

    const limited = await loginPost(request("/api/auth/login", "POST", {
      identifier: "rate-limit@example.com",
      password: "invalid-pass-9",
    }, headers));

    expect(limited.status).toBe(429);
    expect(Number(limited.headers.get("retry-after"))).toBeGreaterThan(0);
  });
});

afterAll(() => {
  database?.close();
  vi.unstubAllEnvs();
});
