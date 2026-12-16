import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import Database from "better-sqlite3";
import { afterAll, describe, expect, it } from "vitest";
import { createAuthRepository } from "../../lib/db/auth-repository";

const directory = mkdtempSync(join(process.cwd(), ".auth-role-migration-test-"));
const databasePath = join(directory, "auth-v1.sqlite");
const versionTwoDatabasePath = join(directory, "auth-v2.sqlite");

afterAll(() => rmSync(directory, { recursive: true, force: true }));

describe("authentication role migration", () => {
  it("converts legacy display roles to the requested plaintext values and preserves user records", () => {
    const legacyDatabase = new Database(databasePath);
    legacyDatabase.exec(`
      CREATE TABLE users (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 100),
        email TEXT NOT NULL COLLATE NOCASE UNIQUE CHECK(length(email) <= 254),
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'General User'
          CHECK(role IN ('General User', 'Super Admin', 'Editor', 'Viewer')),
        status TEXT NOT NULL DEFAULT 'Active' CHECK(status IN ('Active', 'Inactive')),
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      INSERT INTO users VALUES
        ('user-1', 'User One', 'user1@example.com', 'hash-1', 'General User', 'Active', 10, 11),
        ('admin-1', 'Admin One', 'admin@example.com', 'hash-2', 'Super Admin', 'Active', 20, 21),
        ('editor-1', 'Editor One', 'editor@example.com', 'hash-3', 'Editor', 'Active', 30, 31),
        ('viewer-1', 'Viewer One', 'viewer@example.com', 'hash-4', 'Viewer', 'Inactive', 40, 41);
    `);
    legacyDatabase.pragma("user_version = 1");
    legacyDatabase.close();

    const migratedDatabase = new Database(databasePath);
    const repository = createAuthRepository(migratedDatabase);
    const users = ["user-1", "admin-1", "editor-1", "viewer-1"].map((id) => repository.findUserById(id));

    expect(users.map((user) => [user?.id, user?.role])).toEqual([
      ["user-1", "user"],
      ["admin-1", "superadmin"],
      ["editor-1", "editor"],
      ["viewer-1", "viewer"],
    ]);
    expect(users.map((user) => user?.passwordHash)).toEqual(["hash-1", "hash-2", "hash-3", "hash-4"]);
    expect(users[3]).toMatchObject({ status: "Inactive", createdAt: 40, updatedAt: 41 });
    expect(migratedDatabase.pragma("user_version", { simple: true })).toBe(3);
    migratedDatabase.close();
  });

  it("adds usernames to an existing version-two database without losing users", () => {
    const versionTwoDatabase = new Database(versionTwoDatabasePath);
    versionTwoDatabase.exec(`
      CREATE TABLE users (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 100),
        email TEXT NOT NULL COLLATE NOCASE UNIQUE CHECK(length(email) <= 254),
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'user' CHECK(role IN ('user', 'superadmin', 'editor', 'viewer')),
        status TEXT NOT NULL DEFAULT 'Active' CHECK(status IN ('Active', 'Inactive')),
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      INSERT INTO users VALUES ('existing-user', 'Existing User', 'existing@example.com', 'hash', 'user', 'Active', 1, 1);
    `);
    versionTwoDatabase.pragma("user_version = 2");
    versionTwoDatabase.close();

    const migratedDatabase = new Database(versionTwoDatabasePath);
    const repository = createAuthRepository(migratedDatabase);

    expect(repository.findUserById("existing-user")).toMatchObject({ email: "existing@example.com", username: null });
    expect(migratedDatabase.pragma("user_version", { simple: true })).toBe(3);
    expect(migratedDatabase.prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND name = 'users_username_unique'").get()).toBeDefined();
    migratedDatabase.close();
  });
});
