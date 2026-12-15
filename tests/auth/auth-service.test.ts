import Database from "better-sqlite3";
import bcrypt from "bcryptjs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createAuthRepository } from "../../lib/db/auth-repository";
import { createAuthService } from "../../lib/auth/auth-service";

let database: Database.Database;
let service: ReturnType<typeof createAuthService>;
let repository: ReturnType<typeof createAuthRepository>;
let now: number;

beforeEach(() => {
  vi.stubEnv("AUTH_JWT_SECRET", "test-jwt-secret-with-more-than-thirty-two-bytes");
  database = new Database(":memory:");
  repository = createAuthRepository(database);
  now = Date.now();
  service = createAuthService(repository, {
    passwordRounds: 4,
    now: () => now,
  });
});

afterEach(() => {
  database.close();
  vi.unstubAllEnvs();
});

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

  it("issues a signed JWT without persisting a server-side session", async () => {
    await service.register({ name: "Riley", email: "riley@example.com", password: "secure-pass-9", termsAccepted: true });
    const login = await service.login({ email: "riley@example.com", password: "secure-pass-9", remember: false });
    const payload = JSON.parse(Buffer.from(login.sessionToken.split(".")[1], "base64url").toString("utf8")) as Record<string, unknown>;
    const sessionTable = database.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'sessions'").get();

    expect(login.sessionToken.split(".")).toHaveLength(3);
    expect(service.getCurrentUser(login.sessionToken)).toMatchObject({ id: login.user.id, email: "riley@example.com" });
    expect(payload).toMatchObject({ sub: login.user.id, iss: "block-system", aud: "block-system" });
    expect(payload).not.toHaveProperty("role");
    expect(sessionTable).toBeUndefined();
  });

  it("rejects a JWT with a modified signature or a different signing key", async () => {
    await service.register({ name: "Riley", email: "riley@example.com", password: "secure-pass-9", termsAccepted: true });
    const login = await service.login({ email: "riley@example.com", password: "secure-pass-9", remember: false });
    const [header, payload, signature] = login.sessionToken.split(".");
    const modifiedSignature = `${signature.slice(0, -1)}${signature.endsWith("A") ? "B" : "A"}`;
    const otherService = createAuthService(repository, {
      passwordRounds: 4,
      now: () => now,
      jwtSecret: "different-jwt-secret-with-more-than-32-bytes",
    });

    expect(service.getCurrentUser(`${header}.${payload}.${modifiedSignature}`)).toBeNull();
    expect(otherService.getCurrentUser(login.sessionToken)).toBeNull();
  });

  it("rejects a JWT with a non-canonical base64url signature", async () => {
    await service.register({ name: "Riley", email: "riley@example.com", password: "secure-pass-9", termsAccepted: true });
    const login = await service.login({ email: "riley@example.com", password: "secure-pass-9", remember: false });
    const [header, payload, signature] = login.sessionToken.split(".");
    const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
    const lastCharacterIndex = alphabet.indexOf(signature.at(-1) ?? "");
    const alternateSignature = `${signature.slice(0, -1)}${alphabet[lastCharacterIndex + 1]}`;

    expect(Buffer.from(signature, "base64url")).toEqual(Buffer.from(alternateSignature, "base64url"));
    expect(service.getCurrentUser(`${header}.${payload}.${alternateSignature}`)).toBeNull();
  });

  it("requires a strong signing secret", () => {
    expect(() => createAuthService(repository, { jwtSecret: "short" })).toThrow(/at least 32 bytes/);
  });

  it("uses the same invalid-credentials failure for inactive accounts", async () => {
    const user = await service.register({ name: "Riley", email: "riley@example.com", password: "secure-pass-9", termsAccepted: true });
    database.prepare("UPDATE users SET status = 'Inactive' WHERE id = ?").run(user.id);

    await expect(service.login({ email: "riley@example.com", password: "secure-pass-9", remember: false }))
      .rejects.toMatchObject({ status: 401, code: "INVALID_CREDENTIALS" });
  });

  it("embeds the remembered-session lifetime in the signed JWT", async () => {
    await service.register({ name: "Riley", email: "riley@example.com", password: "secure-pass-9", termsAccepted: true });
    const result = await service.login({ email: "riley@example.com", password: "secure-pass-9", remember: true });
    const payload = JSON.parse(Buffer.from(result.sessionToken.split(".")[1], "base64url").toString("utf8")) as { iat: number; exp: number };

    expect(payload.exp - payload.iat).toBe(14 * 24 * 60 * 60);
    expect(database.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'sessions'").get()).toBeUndefined();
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

  it("rejects a session if the account is deactivated after login", async () => {
    const user = await service.register({ name: "Riley", email: "riley@example.com", password: "secure-pass-9", termsAccepted: true });
    const login = await service.login({ email: "riley@example.com", password: "secure-pass-9", remember: false });
    database.prepare("UPDATE users SET status = 'Inactive' WHERE id = ?").run(user.id);

    expect(service.getCurrentUser(login.sessionToken)).toBeNull();
  });
});
