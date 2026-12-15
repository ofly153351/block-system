import { createHash, randomBytes, randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { authContent } from "../../features/auth/content";
import { loginSchema, registerSchema, type LoginInput, type RegisterInput } from "../../features/auth/schemas";
import type { AuthRepository, StoredUser } from "../db/auth-repository";

const DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_BCRYPT_ROUNDS = 12;

export class AuthError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string,
  ) {
    super(message);
    this.name = "AuthError";
  }
}

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: StoredUser["role"];
  status: StoredUser["status"];
  createdAt: number;
}

export interface AuthServiceOptions {
  passwordRounds?: number;
  now?: () => number;
  sessionTokenFactory?: () => string;
}

export function hashSessionToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

function toPublicUser(user: StoredUser): PublicUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    status: user.status,
    createdAt: user.createdAt,
  };
}

function isUniqueConstraint(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error && error.code === "SQLITE_CONSTRAINT_UNIQUE";
}

export function createAuthService(repository: AuthRepository, options: AuthServiceOptions = {}) {
  const rounds = options.passwordRounds ?? DEFAULT_BCRYPT_ROUNDS;
  const now = options.now ?? Date.now;
  const tokenFactory = options.sessionTokenFactory ?? (() => randomBytes(32).toString("base64url"));
  const dummyHash = bcrypt.hash(randomBytes(32).toString("hex"), rounds);

  return {
    async register(input: RegisterInput): Promise<PublicUser> {
      const data = registerSchema.parse(input);
      const existing = repository.findUserByEmail(data.email);
      if (existing) throw new AuthError(authContent.apiErrors.duplicateEmail, 409, "EMAIL_EXISTS");

      const timestamp = now();
      const user = {
        id: randomUUID(),
        name: data.name,
        email: data.email,
        passwordHash: await bcrypt.hash(data.password, rounds),
        role: "General User" as const,
        status: "Active" as const,
        createdAt: timestamp,
      };
      try {
        return toPublicUser(repository.createUser(user));
      } catch (error) {
        if (isUniqueConstraint(error)) throw new AuthError(authContent.apiErrors.duplicateEmail, 409, "EMAIL_EXISTS");
        throw error;
      }
    },

    async login(input: LoginInput, lifetimeMs?: number) {
      const data = loginSchema.parse(input);
      const user = repository.findUserByEmail(data.email);
      const passwordHash = user?.passwordHash ?? await dummyHash;
      const passwordMatches = await bcrypt.compare(data.password, passwordHash);
      if (!user || !passwordMatches || user.status !== "Active") {
        throw new AuthError(authContent.apiErrors.invalidCredentials, 401, "INVALID_CREDENTIALS");
      }

      const sessionToken = tokenFactory();
      const timestamp = now();
      const ttl = lifetimeMs ?? (data.remember ? 14 * DAY_MS : DAY_MS);
      repository.createSession({
        id: randomUUID(),
        userId: user.id,
        tokenHash: hashSessionToken(sessionToken),
        expiresAt: timestamp + ttl,
        createdAt: timestamp,
      });

      return { user: toPublicUser(user), sessionToken, expiresAt: timestamp + ttl };
    },

    getCurrentUser(sessionToken: string | undefined): PublicUser | null {
      if (!sessionToken || sessionToken.length > 128) return null;
      const session = repository.findSessionByTokenHash(hashSessionToken(sessionToken));
      if (!session) return null;
      if (session.expiresAt <= now()) {
        repository.deleteSessionById(session.id);
        return null;
      }
      const user = repository.findUserById(session.userId);
      if (!user || user.status !== "Active") {
        repository.deleteSessionById(session.id);
        return null;
      }
      return toPublicUser(user);
    },

    logout(sessionToken: string | undefined) {
      if (!sessionToken || sessionToken.length > 128) return false;
      return repository.deleteSessionByTokenHash(hashSessionToken(sessionToken));
    },
  };
}

export type AuthService = ReturnType<typeof createAuthService>;
