import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import Database from "better-sqlite3";
import { afterAll, describe, expect, it } from "vitest";
import { createAuthRepository } from "../../lib/db/auth-repository";

const directory = mkdtempSync(join(process.cwd(), ".auth-role-migration-test-"));
const databasePath = join(directory, "auth-v1.sqlite");
const versionTwoDatabasePath = join(directory, "auth-v2.sqlite");
const versionThreeDatabasePath = join(directory, "auth-v3.sqlite");
const versionFourDatabasePath = join(directory, "auth-v4.sqlite");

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
      ["user-1", "GENERAL_USER"],
      ["admin-1", "SUPER_ADMIN"],
      ["editor-1", "GENERAL_USER"],
      ["viewer-1", "GENERAL_USER"],
    ]);
    expect(users.map((user) => user?.passwordHash)).toEqual(["hash-1", "hash-2", "hash-3", "hash-4"]);
    expect(users[3]).toMatchObject({ status: "Inactive", createdAt: 40, updatedAt: 41, sessionVersion: 0, deletedAt: null });
    expect(migratedDatabase.pragma("user_version", { simple: true })).toBe(5);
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

    expect(repository.findUserById("existing-user")).toMatchObject({ email: "existing@example.com", username: null, role: "GENERAL_USER" });
    expect(migratedDatabase.pragma("user_version", { simple: true })).toBe(5);
    expect(migratedDatabase.prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND name = 'users_username_unique'").get()).toBeDefined();
    migratedDatabase.close();
  });

  it("maps legacy account roles and creates page permission tables without losing users", () => {
    const versionThreeDatabase = new Database(versionThreeDatabasePath);
    versionThreeDatabase.exec(`
      CREATE TABLE users (
        id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL COLLATE NOCASE UNIQUE,
        password_hash TEXT NOT NULL, role TEXT NOT NULL, status TEXT NOT NULL,
        created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, username TEXT
      );
      CREATE UNIQUE INDEX users_username_unique ON users(username COLLATE NOCASE) WHERE username IS NOT NULL;
      INSERT INTO users VALUES
        ('user', 'User', 'user@example.com', 'hash-user', 'user', 'Active', 1, 2, 'user'),
        ('admin', 'Admin', 'admin@example.com', 'hash-admin', 'superadmin', 'Active', 3, 4, 'admin'),
        ('editor', 'Editor', 'editor@example.com', 'hash-editor', 'editor', 'Active', 5, 6, 'editor'),
        ('viewer', 'Viewer', 'viewer@example.com', 'hash-viewer', 'viewer', 'Inactive', 7, 8, 'viewer');
    `);
    versionThreeDatabase.pragma("user_version = 3");
    versionThreeDatabase.close();

    const migratedDatabase = new Database(versionThreeDatabasePath);
    const repository = createAuthRepository(migratedDatabase);

    expect(["user", "admin", "editor", "viewer"].map((id) => repository.findUserById(id)?.role)).toEqual([
      "GENERAL_USER", "SUPER_ADMIN", "GENERAL_USER", "GENERAL_USER",
    ]);
    expect(repository.findUserById("editor")).toMatchObject({
      email: "editor@example.com", passwordHash: "hash-editor", sessionVersion: 0, deletedAt: null,
    });
    expect(migratedDatabase.pragma("user_version", { simple: true })).toBe(5);
    expect(migratedDatabase.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('pages', 'page_shares') ORDER BY name").all())
      .toEqual([{ name: "page_shares" }, { name: "pages" }]);
    migratedDatabase.close();
  });

  it("migrates version-four users into the current schema and normalizes role values", () => {
    const versionFourDatabase = new Database(versionFourDatabasePath);
    versionFourDatabase.exec(`
      CREATE TABLE users (
        id TEXT PRIMARY KEY, name TEXT NOT NULL, username TEXT, email TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL, role TEXT NOT NULL, status TEXT NOT NULL,
        session_version INTEGER NOT NULL DEFAULT 0, deleted_at INTEGER,
        created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
      );
      CREATE UNIQUE INDEX users_username_unique ON users(username COLLATE NOCASE) WHERE username IS NOT NULL;
      INSERT INTO users VALUES ('admin-v4', 'Admin V4', 'admin-v4', 'admin-v4@example.com', 'hash', 'SUPER_ADMIN', 'Active', 2, NULL, 1, 2);
    `);
    versionFourDatabase.pragma("user_version = 4");
    versionFourDatabase.close();

    const migratedDatabase = new Database(versionFourDatabasePath);
    const repository = createAuthRepository(migratedDatabase);

    expect(repository.findUserById("admin-v4")).toMatchObject({
      role: "SUPER_ADMIN", sessionVersion: 2, username: "admin-v4", passwordHash: "hash",
    });
    expect(migratedDatabase.pragma("user_version", { simple: true })).toBe(5);
    expect(migratedDatabase.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'pages'").get()).toBeDefined();
    migratedDatabase.close();
  });
});
