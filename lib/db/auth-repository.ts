import Database from "better-sqlite3";
import type { AuthRole } from "../../features/auth/types";

export type UserRole = AuthRole;
export type UserStatus = "Active" | "Inactive";

export interface StoredUser {
  id: string;
  name: string;
  username: string | null;
  email: string;
  passwordHash: string;
  role: UserRole;
  status: UserStatus;
  createdAt: number;
  updatedAt: number;
}

function mapUser(row: Record<string, unknown> | undefined): StoredUser | null {
  if (!row) return null;
  return {
    id: String(row.id),
    name: String(row.name),
    username: typeof row.username === "string" ? row.username : null,
    email: String(row.email),
    passwordHash: String(row.password_hash),
    role: row.role as UserRole,
    status: row.status as UserStatus,
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at),
  };
}

export function createAuthRepository(database: Database.Database) {
  database.pragma("foreign_keys = ON");
  const schemaVersion = Number(database.pragma("user_version", { simple: true }));
  if (schemaVersion > 3) throw new Error(`Unsupported auth database schema version: ${schemaVersion}`);

  if (schemaVersion < 1) {
    const migrate = database.transaction(() => {
      database.exec(`
        CREATE TABLE IF NOT EXISTS users (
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
        DROP TABLE IF EXISTS sessions;
        DROP TABLE IF EXISTS auth_rate_limits;
      `);
      database.pragma("user_version = 1");
    });
    migrate();
  }

  if (schemaVersion < 2) {
    const migrateRoles = database.transaction(() => {
      database.exec(`
        CREATE TABLE users_v2 (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 100),
          email TEXT NOT NULL COLLATE NOCASE UNIQUE CHECK(length(email) <= 254),
          password_hash TEXT NOT NULL,
          role TEXT NOT NULL DEFAULT 'user'
            CHECK(role IN ('user', 'superadmin', 'editor', 'viewer')),
          status TEXT NOT NULL DEFAULT 'Active' CHECK(status IN ('Active', 'Inactive')),
          created_at INTEGER NOT NULL,
          updated_at INTEGER NOT NULL
        );
        INSERT INTO users_v2 (id, name, email, password_hash, role, status, created_at, updated_at)
        SELECT id, name, email, password_hash,
          CASE role
            WHEN 'General User' THEN 'user'
            WHEN 'Super Admin' THEN 'superadmin'
            WHEN 'Editor' THEN 'editor'
            WHEN 'Viewer' THEN 'viewer'
            WHEN 'user' THEN 'user'
            WHEN 'superadmin' THEN 'superadmin'
            WHEN 'editor' THEN 'editor'
            WHEN 'viewer' THEN 'viewer'
            ELSE role
          END,
          status, created_at, updated_at
        FROM users;
        DROP TABLE users;
        ALTER TABLE users_v2 RENAME TO users;
      `);
      database.pragma("user_version = 2");
    });
    migrateRoles();
  }

  if (schemaVersion < 3) {
    const migrateUsernames = database.transaction(() => {
      database.exec(`
        ALTER TABLE users ADD COLUMN username TEXT;
        CREATE UNIQUE INDEX users_username_unique
          ON users(username COLLATE NOCASE) WHERE username IS NOT NULL;
      `);
      database.pragma("user_version = 3");
    });
    migrateUsernames();
  }

  const userByEmail = database.prepare("SELECT * FROM users WHERE email = ? COLLATE NOCASE");
  const userByUsername = database.prepare("SELECT * FROM users WHERE username = ? COLLATE NOCASE");
  const userByName = database.prepare("SELECT * FROM users WHERE name = ? COLLATE NOCASE");
  const userById = database.prepare("SELECT * FROM users WHERE id = ?");
  const allUsers = database.prepare("SELECT * FROM users ORDER BY created_at DESC, id");
  const usernameTaken = database.prepare("SELECT 1 FROM users WHERE username = ? COLLATE NOCASE OR name = ? COLLATE NOCASE LIMIT 1");

  return {
    findUserByEmail(email: string) {
      return mapUser(userByEmail.get(email) as Record<string, unknown> | undefined);
    },
    findUserByUsername(username: string) {
      const exactUsername = userByUsername.get(username) as Record<string, unknown> | undefined;
      if (exactUsername) return mapUser(exactUsername);
      const matches = userByName.all(username) as Record<string, unknown>[];
      return matches.length === 1 ? mapUser(matches[0]) : null;
    },
    isUsernameTaken(username: string) {
      return Boolean(usernameTaken.get(username, username));
    },
    listUsers() {
      return (allUsers.all() as Record<string, unknown>[]).map((row) => mapUser(row)!);
    },
    findUserById(id: string) {
      return mapUser(userById.get(id) as Record<string, unknown> | undefined);
    },
    createUser(user: Omit<StoredUser, "createdAt" | "updatedAt" | "username"> & { createdAt: number; username?: string | null }) {
      database.prepare(`
        INSERT INTO users (id, name, username, email, password_hash, role, status, created_at, updated_at)
        VALUES (@id, @name, @username, @email, @passwordHash, @role, @status, @createdAt, @createdAt)
      `).run({ ...user, username: user.username ?? null });
      return this.findUserById(user.id)!;
    },
  };
}

export type AuthRepository = ReturnType<typeof createAuthRepository>;
