import { createHash } from "node:crypto";
import Database from "better-sqlite3";
import bcrypt from "bcryptjs";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createAuthRepository } from "../../lib/db/auth-repository";
import { createAuthService } from "../../lib/auth/auth-service";

let database: Database.Database;
let service: ReturnType<typeof createAuthService>;
let repository: ReturnType<typeof createAuthRepository>;
let now: number;

beforeEach(() => {
  database = new Database(":memory:");
  repository = createAuthRepository(database);
  now = Date.now();
  service = createAuthService(repository, {
    passwordRounds: 4,
    now: () => now,
  });
});

afterEach(() => database.close());

describe("authentication service", () => {
  it("registers normalized users with a password hash and default role", async () => {
    const user = await service.register({
      name: "  Riley Editor  ",
      email: "  RILEY@Example.COM ",
      password: "secure-pass-9",
      termsAccepted: true,
    });

    const stored = repository.findUserByEmail("riley@example.com");
    expect(user).toMatchObject({ name: "Riley Editor", email: "riley@example.com", role: "General User", status: "Active" });
    expect(user).not.toHaveProperty("passwordHash");
    expect(stored?.passwordHash).not.toBe("secure-pass-9");
    expect(await bcrypt.compare("secure-pass-9", stored!.passwordHash)).toBe(true);
  });

  it("rejects duplicate emails independent of letter case", async () => {
    await service.register({ name: "First", email: "same@example.com", password: "secure-pass-9", termsAccepted: true });

    await expect(service.register({ name: "Second", email: "SAME@example.com", password: "secure-pass-9", termsAccepted: true }))
      .rejects.toMatchObject({ status: 409, code: "EMAIL_EXISTS" });
  });

  it("uses the same invalid-credentials failure for inactive accounts", async () => {
    const user = await service.register({ name: "Riley", email: "riley@example.com", password: "secure-pass-9", termsAccepted: true });
    database.prepare("UPDATE users SET status = 'Inactive' WHERE id = ?").run(user.id);

    await expect(service.login({ email: "riley@example.com", password: "secure-pass-9", remember: false }))
      .rejects.toMatchObject({ status: 401, code: "INVALID_CREDENTIALS" });
  });

  it("creates a session with only a hash of the raw token stored", async () => {
    await service.register({ name: "Riley", email: "riley@example.com", password: "secure-pass-9", termsAccepted: true });
    const result = await service.login({ email: "riley@example.com", password: "secure-pass-9", remember: true });
    const stored = database.prepare("SELECT token_hash, expires_at FROM sessions WHERE user_id = ?").get(result.user.id) as { token_hash: string; expires_at: number };

    expect(stored.token_hash).toBe(createHash("sha256").update(result.sessionToken).digest("hex"));
    expect(stored.token_hash).not.toBe(result.sessionToken);
    expect(stored.expires_at - now).toBe(14 * 24 * 60 * 60 * 1000);
    expect(result.user).not.toHaveProperty("passwordHash");
  });

  it("rejects invalid credentials with a generic authentication error", async () => {
    await service.register({ name: "Riley", email: "riley@example.com", password: "secure-pass-9", termsAccepted: true });

    await expect(service.login({ email: "riley@example.com", password: "wrong-pass-9", remember: false }))
      .rejects.toMatchObject({ status: 401, code: "INVALID_CREDENTIALS" });
    await expect(service.login({ email: "missing@example.com", password: "wrong-pass-9", remember: false }))
      .rejects.toMatchObject({ status: 401, code: "INVALID_CREDENTIALS" });
  });

  it("returns only an active user for an unexpired session", async () => {
    await service.register({ name: "Riley", email: "riley@example.com", password: "secure-pass-9", termsAccepted: true });
    const login = await service.login({ email: "riley@example.com", password: "secure-pass-9", remember: false });

    expect(await service.getCurrentUser(login.sessionToken)).toMatchObject({ id: login.user.id, email: "riley@example.com" });
    expect(await service.getCurrentUser("invalid-token")).toBeNull();

    now += 24 * 60 * 60 * 1000;
    expect(await service.getCurrentUser(login.sessionToken)).toBeNull();
  });

  it("invalidates sessions on logout", async () => {
    await service.register({ name: "Riley", email: "riley@example.com", password: "secure-pass-9", termsAccepted: true });
    const login = await service.login({ email: "riley@example.com", password: "secure-pass-9", remember: false });

    service.logout(login.sessionToken);

    expect(await service.getCurrentUser(login.sessionToken)).toBeNull();
  });

  it("rejects a session if the account is deactivated after login", async () => {
    const user = await service.register({ name: "Riley", email: "riley@example.com", password: "secure-pass-9", termsAccepted: true });
    const login = await service.login({ email: "riley@example.com", password: "secure-pass-9", remember: false });
    database.prepare("UPDATE users SET status = 'Inactive' WHERE id = ?").run(user.id);

    expect(service.getCurrentUser(login.sessionToken)).toBeNull();
  });

  it("limits attempts atomically and allows them again after the window expires", () => {
    expect(repository.consumeRateLimit("login:test", 2, 1_000, now).allowed).toBe(true);
    expect(repository.consumeRateLimit("login:test", 2, 1_000, now).allowed).toBe(true);
    expect(repository.consumeRateLimit("login:test", 2, 1_000, now).allowed).toBe(false);

    now += 1_000;
    expect(repository.consumeRateLimit("login:test", 2, 1_000, now).allowed).toBe(true);
  });
});
