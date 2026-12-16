import Database from "better-sqlite3";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createAuthRepository } from "../../lib/db/auth-repository";
import { createAuthService } from "../../lib/auth/auth-service";

let database: Database.Database;
let repository: ReturnType<typeof createAuthRepository>;
let service: ReturnType<typeof createAuthService>;

beforeEach(() => {
  vi.stubEnv("AUTH_JWT_SECRET", "test-jwt-secret-with-more-than-thirty-two-bytes");
  database = new Database(":memory:");
  repository = createAuthRepository(database);
  service = createAuthService(repository, { passwordRounds: 4 });
});

afterEach(() => {
  database.close();
  vi.unstubAllEnvs();
});

const registration = (name = "Riley", email = "riley@example.com") => ({
  name,
  email,
  password: "secure-pass-9",
  termsAccepted: true as const,
});

describe("auth service", () => {
  it("registers a user with a hashed password", async () => {
    const user = await service.register(registration());
    const stored = repository.findUserByEmail(user.email);
    expect(user).toMatchObject({ role: "user", status: "Active" });
    expect(stored?.passwordHash).not.toBe("secure-pass-9");
  });

  it("rejects duplicate email addresses", async () => {
    await service.register(registration());
    await expect(service.register(registration("Other", "RILEY@example.com")))
      .rejects.toMatchObject({ status: 409, code: "EMAIL_EXISTS" });
  });

  it("rejects duplicate case-insensitive registration usernames", async () => {
    await service.register(registration("Riley"));

    await expect(service.register(registration("rIlEy", "other@example.com")))
      .rejects.toMatchObject({ status: 409, code: "USERNAME_EXISTS" });
  });

  it("logs in by username or email", async () => {
    await service.register(registration("Riley"));
    const byUsername = await service.login({ identifier: "Riley", password: "secure-pass-9", remember: false });
    const byEmail = await service.login({ identifier: "riley@example.com", password: "secure-pass-9", remember: false });
    expect(byUsername.user.id).toBe(byEmail.user.id);
  });

  it("creates an admin-managed user with a distinct username and email", async () => {
    const user = await service.createManagedUser({
      name: "Priya Nair",
      username: "Priya.Nair",
      email: "priya@example.com",
      password: "secure-pass-9",
      role: "editor",
    });
    const login = await service.login({ identifier: "priya.nair", password: "secure-pass-9", remember: false });

    expect(user).toMatchObject({
      name: "Priya Nair",
      username: "priya.nair",
      email: "priya@example.com",
      role: "editor",
      status: "Active",
    });
    expect(login.user.id).toBe(user.id);
    expect(user).not.toHaveProperty("passwordHash");
  });

  it("rejects case-insensitive duplicate managed usernames", async () => {
    await service.createManagedUser({
      name: "Priya Nair",
      username: "priya.nair",
      email: "priya@example.com",
      password: "secure-pass-9",
      role: "user",
    });

    await expect(service.createManagedUser({
      name: "Another Person",
      username: "PRIYA.NAIR",
      email: "another@example.com",
      password: "secure-pass-9",
      role: "user",
    })).rejects.toMatchObject({ status: 409, code: "USERNAME_EXISTS" });
  });

  it("rejects invalid credentials and inactive users", async () => {
    const user = await service.register(registration());
    await expect(service.login({ identifier: user.email, password: "wrong-pass-9", remember: false }))
      .rejects.toMatchObject({ status: 401, code: "INVALID_CREDENTIALS" });
    database.prepare("UPDATE users SET status = 'Inactive' WHERE id = ?").run(user.id);
    await expect(service.login({ identifier: user.email, password: "secure-pass-9", remember: false }))
      .rejects.toMatchObject({ status: 401, code: "INVALID_CREDENTIALS" });
  });

  it("accepts a valid session and rejects it after deactivation", async () => {
    const user = await service.register(registration());
    const login = await service.login({ identifier: user.email, password: "secure-pass-9", remember: false });
    expect(service.getCurrentUser(login.sessionToken)?.id).toBe(user.id);
    database.prepare("UPDATE users SET status = 'Inactive' WHERE id = ?").run(user.id);
    expect(service.getCurrentUser(login.sessionToken)).toBeNull();
  });
});
