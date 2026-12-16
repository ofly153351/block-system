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
    expect(user).toMatchObject({ role: "GENERAL_USER", status: "Active" });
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

  it("uses the username as the display name for an admin-managed user", async () => {
    const user = await service.createManagedUser({
      name: "Priya Nair",
      username: "Priya.Nair",
      email: "priya@example.com",
      password: "secure-pass-9",
      role: "GENERAL_USER",
      status: "Active",
    });
    const login = await service.login({ identifier: "priya.nair", password: "secure-pass-9", remember: false });

    expect(user).toMatchObject({
      name: "Priya Nair",
      username: "priya.nair",
      email: "priya@example.com",
      role: "GENERAL_USER",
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
      role: "GENERAL_USER",
      status: "Active",
    });

    await expect(service.createManagedUser({
      name: "Another Person",
      username: "PRIYA.NAIR",
      email: "another@example.com",
      password: "secure-pass-9",
      role: "GENERAL_USER",
      status: "Active",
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

  it("invalidates existing sessions after account status changes", async () => {
    const user = await service.register(registration());
    const login = await service.login({ identifier: user.email, password: "secure-pass-9", remember: false });
    expect(service.getCurrentUser(login.sessionToken)?.id).toBe(user.id);
    database.prepare("UPDATE users SET status = 'Inactive', session_version = session_version + 1 WHERE id = ?").run(user.id);
    expect(service.getCurrentUser(login.sessionToken)).toBeNull();
    database.prepare("UPDATE users SET status = 'Active' WHERE id = ?").run(user.id);
    expect(service.getCurrentUser(login.sessionToken)).toBeNull();
  });

  it("invalidates a signed-in user's session when Super Admin deactivates the account", async () => {
    const admin = await service.createManagedUser({
      name: "Workspace Admin", username: "workspace-admin", email: "admin@example.com",
      password: "secure-pass-9", role: "SUPER_ADMIN", status: "Active",
    });
    const member = await service.register(registration("Member", "member@example.com"));
    const login = await service.login({ identifier: member.email, password: "secure-pass-9", remember: false });

    const updated = service.updateManagedUser(member.id, { status: "Inactive" });

    expect(updated.status).toBe("Inactive");
    expect(service.getCurrentUser(login.sessionToken)).toBeNull();
    expect(repository.findUserById(admin.id)?.status).toBe("Active");
  });

  it("invalidates a signed-in user's session when Super Admin changes the account role", async () => {
    await service.createManagedUser({
      name: "Workspace Admin", username: "workspace-admin", email: "admin@example.com",
      password: "secure-pass-9", role: "SUPER_ADMIN", status: "Active",
    });
    const member = await service.register(registration("Member", "member@example.com"));
    const login = await service.login({ identifier: member.email, password: "secure-pass-9", remember: false });

    service.updateManagedUser(member.id, { role: "SUPER_ADMIN" });

    expect(service.getCurrentUser(login.sessionToken)).toBeNull();
  });

  it("prevents deactivating the last active Super Admin", async () => {
    const admin = await service.createManagedUser({
      name: "Only Admin", username: "only-admin", email: "only-admin@example.com",
      password: "secure-pass-9", role: "SUPER_ADMIN", status: "Active",
    });

    expect(() => service.updateManagedUser(admin.id, { status: "Inactive" }))
      .toThrow(expect.objectContaining({ status: 409, code: "LAST_SUPER_ADMIN" }));
    expect(repository.findUserById(admin.id)?.status).toBe("Active");
  });

  it("soft-deletes managed accounts and rejects their signed-in sessions", async () => {
    await service.createManagedUser({
      name: "Workspace Admin", username: "workspace-admin", email: "admin@example.com",
      password: "secure-pass-9", role: "SUPER_ADMIN", status: "Active",
    });
    const member = await service.register(registration("Member", "member@example.com"));
    const login = await service.login({ identifier: member.email, password: "secure-pass-9", remember: false });

    const deleted = service.deleteManagedUser(member.id);

    expect(deleted.status).toBe("Deleted");
    expect(repository.findUserById(member.id)).toMatchObject({ status: "Inactive", deletedAt: expect.any(Number) });
    expect(service.getCurrentUser(login.sessionToken)).toBeNull();
  });
});
