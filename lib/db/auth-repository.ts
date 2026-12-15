import Database from "better-sqlite3";

export type UserRole = "General User" | "Super Admin" | "Editor" | "Viewer";
export type UserStatus = "Active" | "Inactive";

export interface StoredUser {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  status: UserStatus;
  createdAt: number;
  updatedAt: number;
}

export interface StoredSession {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: number;
  createdAt: number;
}

function mapUser(row: Record<string, unknown> | undefined): StoredUser | null {
  if (!row) return null;
  return {
    id: String(row.id),
    name: String(row.name),
    email: String(row.email),
    passwordHash: String(row.password_hash),
    role: row.role as UserRole,
    status: row.status as UserStatus,
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at),
  };
}

function mapSession(row: Record<string, unknown> | undefined): StoredSession | null {
  if (!row) return null;
  return {
    id: String(row.id),
    userId: String(row.user_id),
    tokenHash: String(row.token_hash),
    expiresAt: Number(row.expires_at),
    createdAt: Number(row.created_at),
  };
}

export function createAuthRepository(database: Database.Database) {
  database.pragma("foreign_keys = ON");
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
    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE CHECK(length(token_hash) = 64),
      expires_at INTEGER NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS sessions_user_id_idx ON sessions(user_id);
    CREATE TABLE IF NOT EXISTS auth_rate_limits (
      bucket_key TEXT PRIMARY KEY,
      attempts INTEGER NOT NULL,
      window_started_at INTEGER NOT NULL,
      blocked_until INTEGER NOT NULL DEFAULT 0
    );
  `);

  const userByEmail = database.prepare("SELECT * FROM users WHERE email = ? COLLATE NOCASE");
  const userById = database.prepare("SELECT * FROM users WHERE id = ?");
  const sessionByTokenHash = database.prepare("SELECT * FROM sessions WHERE token_hash = ?");

  return {
    findUserByEmail(email: string) {
      return mapUser(userByEmail.get(email) as Record<string, unknown> | undefined);
    },
    findUserById(id: string) {
      return mapUser(userById.get(id) as Record<string, unknown> | undefined);
    },
    createUser(user: Omit<StoredUser, "createdAt" | "updatedAt"> & { createdAt: number }) {
      database.prepare(`
        INSERT INTO users (id, name, email, password_hash, role, status, created_at, updated_at)
        VALUES (@id, @name, @email, @passwordHash, @role, @status, @createdAt, @createdAt)
      `).run(user);
      return this.findUserById(user.id)!;
    },
    findSessionByTokenHash(tokenHash: string) {
      return mapSession(sessionByTokenHash.get(tokenHash) as Record<string, unknown> | undefined);
    },
    createSession(session: StoredSession) {
      database.prepare(`
        INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at)
        VALUES (@id, @userId, @tokenHash, @expiresAt, @createdAt)
      `).run(session);
    },
    deleteSessionByTokenHash(tokenHash: string) {
      return database.prepare("DELETE FROM sessions WHERE token_hash = ?").run(tokenHash).changes > 0;
    },
    deleteSessionById(id: string) {
      database.prepare("DELETE FROM sessions WHERE id = ?").run(id);
    },
    consumeRateLimit(bucketKey: string, limit: number, windowMs: number, now: number) {
      const consume = database.transaction(() => {
        const current = database.prepare("SELECT * FROM auth_rate_limits WHERE bucket_key = ?").get(bucketKey) as {
          attempts: number;
          window_started_at: number;
          blocked_until: number;
        } | undefined;
        if (!current || now - current.window_started_at >= windowMs) {
          database.prepare(`
            INSERT INTO auth_rate_limits (bucket_key, attempts, window_started_at, blocked_until)
            VALUES (?, 1, ?, 0)
            ON CONFLICT(bucket_key) DO UPDATE SET attempts = 1, window_started_at = excluded.window_started_at, blocked_until = 0
          `).run(bucketKey, now);
          return { allowed: true, retryAfterSeconds: 0 };
        }
        if (current.blocked_until > now || current.attempts >= limit) {
          const blockedUntil = current.blocked_until > now ? current.blocked_until : current.window_started_at + windowMs;
          database.prepare("UPDATE auth_rate_limits SET blocked_until = ? WHERE bucket_key = ?").run(blockedUntil, bucketKey);
          return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((blockedUntil - now) / 1000)) };
        }
        database.prepare("UPDATE auth_rate_limits SET attempts = attempts + 1 WHERE bucket_key = ?").run(bucketKey);
        return { allowed: true, retryAfterSeconds: 0 };
      });
      return consume();
    },
  };
}

export type AuthRepository = ReturnType<typeof createAuthRepository>;
