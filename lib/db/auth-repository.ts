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
  sessionVersion: number;
  deletedAt: number | null;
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
    sessionVersion: Number(row.session_version ?? 0),
    deletedAt: row.deleted_at == null ? null : Number(row.deleted_at),
  };
}

function migrateCurrentSchema(database: Database.Database) {
  let version = Number(database.pragma("user_version", { simple: true }));

  if (version < 4) {
    const migrateRolesAndSessions = database.transaction(() => {
      database.exec(`
        ALTER TABLE users RENAME TO users_v4;
        CREATE TABLE users (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 100),
          username TEXT,
          email TEXT NOT NULL COLLATE NOCASE UNIQUE CHECK(length(email) <= 254),
          password_hash TEXT NOT NULL,
          role TEXT NOT NULL CHECK(role IN ('GENERAL_USER', 'SUPER_ADMIN')),
          status TEXT NOT NULL DEFAULT 'Active' CHECK(status IN ('Active', 'Inactive')),
          session_version INTEGER NOT NULL DEFAULT 0,
          deleted_at INTEGER,
          created_at INTEGER NOT NULL,
          updated_at INTEGER NOT NULL
        );
        INSERT INTO users (id, name, username, email, password_hash, role, status, created_at, updated_at)
        SELECT id, name, username, email, password_hash,
          CASE role
            WHEN 'superadmin' THEN 'SUPER_ADMIN'
            WHEN 'Super Admin' THEN 'SUPER_ADMIN'
            ELSE 'GENERAL_USER'
          END,
          status, created_at, updated_at
        FROM users_v4;
        DROP TABLE users_v4;
        CREATE UNIQUE INDEX users_username_unique
          ON users(username COLLATE NOCASE) WHERE username IS NOT NULL;
      `);
      database.pragma("user_version = 4");
    });
    migrateRolesAndSessions();
    version = 4;
  }

  if (version < 5) {
    const migratePagesAndSharing = database.transaction(() => {
      database.exec(`
        CREATE TABLE pages (
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 200),
          slug TEXT NOT NULL,
          owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
          publication_status TEXT NOT NULL DEFAULT 'DRAFT' CHECK(publication_status IN ('DRAFT', 'PUBLISHED')),
          created_at INTEGER NOT NULL,
          updated_at INTEGER NOT NULL,
          published_at INTEGER,
          deleted_at INTEGER
        );
        CREATE UNIQUE INDEX pages_slug_unique
          ON pages(slug COLLATE NOCASE) WHERE deleted_at IS NULL;
        CREATE INDEX pages_owner_updated ON pages(owner_id, updated_at DESC, id);
        CREATE TABLE page_shares (
          page_id TEXT NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
          permission TEXT NOT NULL CHECK(permission IN ('EDITOR', 'VIEWER')),
          created_at INTEGER NOT NULL,
          updated_at INTEGER NOT NULL,
          PRIMARY KEY(page_id, user_id)
        );
        CREATE INDEX page_shares_user_page ON page_shares(user_id, page_id);
      `);
      database.pragma("user_version = 5");
    });
    migratePagesAndSharing();
  }
}

export function createAuthRepository(database: Database.Database) {
  database.pragma("foreign_keys = ON");
  const schemaVersion = Number(database.pragma("user_version", { simple: true }));
  if (schemaVersion > 5) throw new Error(`Unsupported auth database schema version: ${schemaVersion}`);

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

  migrateCurrentSchema(database);

  const userByEmail = database.prepare("SELECT * FROM users WHERE email = ? COLLATE NOCASE");
  const userByUsername = database.prepare("SELECT * FROM users WHERE username = ? COLLATE NOCASE");
  const userByName = database.prepare("SELECT * FROM users WHERE name = ? COLLATE NOCASE");
  const userById = database.prepare("SELECT * FROM users WHERE id = ?");
  const usernameTaken = database.prepare("SELECT 1 FROM users WHERE (username = ? COLLATE NOCASE OR (username IS NULL AND name = ? COLLATE NOCASE)) AND id != COALESCE(?, '') LIMIT 1");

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
    isUsernameTaken(username: string, exceptUserId?: string) {
      return Boolean(usernameTaken.get(username, username, exceptUserId ?? ""));
    },
    listUsers(options: { search?: string; role?: UserRole; status?: UserStatus | "Deleted"; offset?: number; limit?: number } = {}) {
      const where: string[] = [];
      const parameters: Record<string, string | number> = {};
      if (options.search) {
        const search = `%${options.search.replace(/[\\%_]/g, "\\$&")}%`;
        where.push("(name LIKE @search ESCAPE '\\' OR username LIKE @search ESCAPE '\\' OR email LIKE @search ESCAPE '\\')");
        parameters.search = search;
      }
      if (options.role) {
        where.push("role = @role");
        parameters.role = options.role;
      }
      if (options.status === "Deleted") where.push("deleted_at IS NOT NULL");
      else if (options.status) {
        where.push("status = @status AND deleted_at IS NULL");
        parameters.status = options.status;
      }
      const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
      const offset = Math.max(0, options.offset ?? 0);
      const limit = Math.min(100, Math.max(1, options.limit ?? 25));
      return (database.prepare(`SELECT * FROM users ${whereSql} ORDER BY created_at DESC, id LIMIT @limit OFFSET @offset`)
        .all({ ...parameters, limit, offset }) as Record<string, unknown>[]).map((row) => mapUser(row)!);
    },
    findActiveUsersForSharing(search: string, limit = 20) {
      const pattern = `%${search.replace(/[\\%_]/g, "\\$&")}%`;
      return (database.prepare(`
        SELECT * FROM users
        WHERE status = 'Active' AND deleted_at IS NULL
          AND (name LIKE ? ESCAPE '\\' OR username LIKE ? ESCAPE '\\' OR email LIKE ? ESCAPE '\\')
        ORDER BY name COLLATE NOCASE, id LIMIT ?
      `).all(pattern, pattern, pattern, Math.min(50, Math.max(1, limit))) as Record<string, unknown>[])
        .map((row) => mapUser(row)!);
    },
    findUserById(id: string) {
      return mapUser(userById.get(id) as Record<string, unknown> | undefined);
    },
    createUser(user: Omit<StoredUser, "createdAt" | "updatedAt" | "username" | "sessionVersion" | "deletedAt"> & { createdAt: number; username?: string | null }) {
      database.prepare(`
        INSERT INTO users (id, name, username, email, password_hash, role, status, created_at, updated_at)
        VALUES (@id, @name, @username, @email, @passwordHash, @role, @status, @createdAt, @createdAt)
      `).run({ ...user, username: user.username ?? null });
      return this.findUserById(user.id)!;
    },
    updateUser(id: string, changes: Partial<Pick<StoredUser, "name" | "username" | "email" | "role" | "status">>, timestamp: number) {
      const columns: Record<keyof typeof changes, string> = {
        name: "name", username: "username", email: "email", role: "role", status: "status",
      };
      const entries = Object.entries(changes).filter(([, value]) => value !== undefined);
      if (!entries.length) return this.findUserById(id);
      const assignments = entries.map(([key]) => `${columns[key as keyof typeof changes]} = @${key}`);
      const parameterValues = Object.fromEntries(entries);
      const accessChanged = "role" in changes || "status" in changes;
      database.prepare(`UPDATE users SET ${assignments.join(", ")}, updated_at = @timestamp${accessChanged ? ", session_version = session_version + 1" : ""} WHERE id = @id`)
        .run({ ...parameterValues, timestamp, id });
      return this.findUserById(id);
    },
    softDeleteUser(id: string, timestamp: number) {
      database.prepare("UPDATE users SET status = 'Inactive', deleted_at = @timestamp, session_version = session_version + 1, updated_at = @timestamp WHERE id = @id AND deleted_at IS NULL")
        .run({ id, timestamp });
      return this.findUserById(id);
    },
    countActiveSuperAdmins() {
      return Number((database.prepare("SELECT COUNT(*) AS count FROM users WHERE role = 'SUPER_ADMIN' AND status = 'Active' AND deleted_at IS NULL").get() as { count: number }).count);
    },
    transaction<T>(operation: () => T): T {
      return database.transaction(operation)();
    },
  };
}

export type AuthRepository = ReturnType<typeof createAuthRepository>;
