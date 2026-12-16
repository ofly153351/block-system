import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import Database from "better-sqlite3";
import { afterAll, describe, expect, it, vi } from "vitest";
import { createAuthRepository } from "../../lib/db/auth-repository";
import { createAuthService } from "../../lib/auth/auth-service";

const directory = mkdtempSync(join(process.cwd(), ".auth-persistence-test-"));
const databasePath = join(directory, "auth.sqlite");
const legacyDatabasePath = join(directory, "legacy.sqlite");

afterAll(() => {
  vi.unstubAllEnvs();
  rmSync(directory, { recursive: true, force: true });
});

describe("authentication persistence", () => {
  it("retains users after the database connection is reopened with JWT auth", async () => {
    vi.stubEnv("AUTH_JWT_SECRET", "test-jwt-secret-with-more-than-thirty-two-bytes");
    const firstDatabase = new Database(databasePath);
    const firstRepository = createAuthRepository(firstDatabase);
    const firstService = createAuthService(firstRepository, { passwordRounds: 4 });
    const registered = await firstService.register({
      name: "Persistent User",
      email: "persistent@example.com",
      password: "secure-pass-9",
      termsAccepted: true,
    });
    const login = await firstService.login({
      identifier: "persistent@example.com",
      password: "secure-pass-9",
      remember: false,
    });
    firstDatabase.close();

    const reopenedDatabase = new Database(databasePath);
    const reopenedRepository = createAuthRepository(reopenedDatabase);
    const reopenedService = createAuthService(reopenedRepository, { passwordRounds: 4 });
    const user = reopenedRepository.findUserById(registered.id);

    expect(user?.email).toBe("persistent@example.com");
    expect(reopenedDatabase.pragma("user_version", { simple: true })).toBe(5);
    expect(reopenedService.getCurrentUser(login.sessionToken)?.id).toBe(registered.id);
    expect(reopenedDatabase.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'sessions'").get()).toBeUndefined();
    expect(reopenedDatabase.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'auth_rate_limits'").get()).toBeUndefined();
    reopenedDatabase.close();
  });

  it("drops legacy session and rate-limit tables while preserving user records", () => {
    const legacyDatabase = new Database(legacyDatabasePath);
    legacyDatabase.exec(`
      CREATE TABLE users (
        id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL, role TEXT NOT NULL, status TEXT NOT NULL,
        created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
      );
      CREATE TABLE sessions (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, token_hash TEXT NOT NULL UNIQUE, expires_at INTEGER NOT NULL, created_at INTEGER NOT NULL);
      CREATE TABLE auth_rate_limits (bucket_key TEXT PRIMARY KEY, attempts INTEGER NOT NULL, window_started_at INTEGER NOT NULL, blocked_until INTEGER NOT NULL DEFAULT 0);
      INSERT INTO users VALUES ('preserve-user', 'Preserve User', 'preserve@example.com', 'test-hash', 'General User', 'Active', 1, 1);
      INSERT INTO sessions VALUES ('old-session', 'preserve-user', 'old-token-hash', 2, 1);
      INSERT INTO auth_rate_limits VALUES ('old-bucket', 1, 1, 0);
    `);
    legacyDatabase.close();

    const migratedDatabase = new Database(legacyDatabasePath);
    const migratedRepository = createAuthRepository(migratedDatabase);
    const tables = migratedDatabase.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[];

    expect(migratedRepository.findUserById("preserve-user")).toMatchObject({ email: "preserve@example.com", role: "GENERAL_USER" });
    expect(tables.map(({ name }) => name)).not.toContain("sessions");
    expect(tables.map(({ name }) => name)).not.toContain("auth_rate_limits");
    expect(migratedDatabase.pragma("user_version", { simple: true })).toBe(5);
    migratedDatabase.close();
  });
});
