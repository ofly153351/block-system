import { createHmac, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import bcrypt from "bcryptjs";
import { authContent } from "../../features/auth/content";
import { createManagedUserSchema, loginSchema, registerSchema, type CreateManagedUserInput, type LoginInput, type RegisterInput } from "../../features/auth/schemas";
import type { AuthRepository, StoredUser } from "../db/auth-repository";

const DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_BCRYPT_ROUNDS = 12;
const JWT_HEADER = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
const JWT_ISSUER = "block-system";
const JWT_MAX_LIFETIME_SECONDS = 14 * 24 * 60 * 60;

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
  username: string;
  email: string;
  role: StoredUser["role"];
  status: StoredUser["status"];
  createdAt: number;
}

export interface AuthServiceOptions {
  passwordRounds?: number;
  now?: () => number;
  jwtSecret?: string;
}

function requireJwtSecret(configuredSecret?: string) {
  const secret = configuredSecret ?? process.env.AUTH_JWT_SECRET;
  if (!secret || Buffer.byteLength(secret, "utf8") < 32) {
    throw new Error("AUTH_JWT_SECRET must be configured with at least 32 bytes.");
  }
  return secret;
}

function signSessionToken(userId: string, issuedAt: number, expiresAt: number, secret: string) {
  const payload = Buffer.from(JSON.stringify({
    iss: JWT_ISSUER,
    aud: JWT_ISSUER,
    sub: userId,
    iat: Math.floor(issuedAt / 1000),
    exp: Math.floor(expiresAt / 1000),
  })).toString("base64url");
  const unsignedToken = `${JWT_HEADER}.${payload}`;
  const signature = createHmac("sha256", secret).update(unsignedToken).digest("base64url");
  return `${unsignedToken}.${signature}`;
}

function isCanonicalBase64UrlSegment(segment: string) {
  return Buffer.from(segment, "base64url").toString("base64url") === segment;
}

function verifySessionToken(token: string | undefined, secret: string, now: number) {
  if (!token || token.length > 2048) return null;
  const [headerSegment, payloadSegment, signatureSegment, extraSegment] = token.split(".");
  if (!headerSegment || !payloadSegment || !signatureSegment || extraSegment !== undefined) return null;
  if (![headerSegment, payloadSegment, signatureSegment].every((segment) =>
    /^[A-Za-z0-9_-]+$/.test(segment) && isCanonicalBase64UrlSegment(segment),
  )) return null;

  try {
    const header = JSON.parse(Buffer.from(headerSegment, "base64url").toString("utf8")) as { alg?: string; typ?: string };
    if (header.alg !== "HS256" || header.typ !== "JWT") return null;

    const unsignedToken = `${headerSegment}.${payloadSegment}`;
    const expectedSignature = createHmac("sha256", secret).update(unsignedToken).digest();
    const receivedSignature = Buffer.from(signatureSegment, "base64url");
    if (receivedSignature.length !== expectedSignature.length || !timingSafeEqual(receivedSignature, expectedSignature)) return null;

    const payload = JSON.parse(Buffer.from(payloadSegment, "base64url").toString("utf8")) as {
      aud?: string;
      exp?: number;
      iat?: number;
      iss?: string;
      sub?: string;
    };
    const nowSeconds = Math.floor(now / 1000);
    if (
      payload.iss !== JWT_ISSUER ||
      payload.aud !== JWT_ISSUER ||
      typeof payload.sub !== "string" ||
      payload.sub.length === 0 ||
      !Number.isInteger(payload.iat) ||
      !Number.isInteger(payload.exp) ||
      payload.iat! > nowSeconds + 60 ||
      payload.exp! <= nowSeconds ||
      payload.exp! <= payload.iat! ||
      payload.exp! - payload.iat! > JWT_MAX_LIFETIME_SECONDS
    ) return null;

    return payload.sub;
  } catch {
    return null;
  }
}

function toPublicUser(user: StoredUser): PublicUser {
  return {
    id: user.id,
    name: user.name,
    username: user.username ?? user.name,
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
  const jwtSecret = requireJwtSecret(options.jwtSecret);
  const dummyHash = bcrypt.hash(randomBytes(32).toString("hex"), rounds);

  return {
    async register(input: RegisterInput): Promise<PublicUser> {
      const data = registerSchema.parse(input);
      const existing = repository.findUserByEmail(data.email);
      if (existing) throw new AuthError(authContent.apiErrors.duplicateEmail, 409, "EMAIL_EXISTS");
      if (repository.isUsernameTaken(data.name)) {
        throw new AuthError(authContent.apiErrors.duplicateUsername, 409, "USERNAME_EXISTS");
      }

      const timestamp = now();
      const user = {
        id: randomUUID(),
        name: data.name,
        username: data.name.toLowerCase(),
        email: data.email,
        passwordHash: await bcrypt.hash(data.password, rounds),
        role: "user" as const,
        status: "Active" as const,
        createdAt: timestamp,
      };
      try {
        return toPublicUser(repository.createUser(user));
      } catch (error) {
        if (isUniqueConstraint(error)) {
          const isUsernameConflict = String(error).includes("users.username");
          const message = isUsernameConflict ? authContent.apiErrors.duplicateUsername : authContent.apiErrors.duplicateEmail;
          throw new AuthError(message, 409, isUsernameConflict ? "USERNAME_EXISTS" : "EMAIL_EXISTS");
        }
        throw error;
      }
    },

    async createManagedUser(input: CreateManagedUserInput): Promise<PublicUser> {
      const data = createManagedUserSchema.parse(input);
      if (repository.findUserByEmail(data.email)) {
        throw new AuthError(authContent.apiErrors.duplicateEmail, 409, "EMAIL_EXISTS");
      }
      if (repository.isUsernameTaken(data.username)) {
        throw new AuthError(authContent.apiErrors.duplicateUsername, 409, "USERNAME_EXISTS");
      }

      const timestamp = now();
      try {
        const user = repository.createUser({
          id: randomUUID(),
          name: data.name,
          username: data.username,
          email: data.email,
          passwordHash: await bcrypt.hash(data.password, rounds),
          role: data.role,
          status: "Active",
          createdAt: timestamp,
        });
        return toPublicUser(user);
      } catch (error) {
        if (isUniqueConstraint(error)) {
          const isUsernameConflict = String(error).includes("users.username");
          const message = isUsernameConflict ? authContent.apiErrors.duplicateUsername : authContent.apiErrors.duplicateEmail;
          throw new AuthError(message, 409, isUsernameConflict ? "USERNAME_EXISTS" : "EMAIL_EXISTS");
        }
        throw error;
      }
    },

    async login(input: LoginInput, lifetimeMs?: number) {
      const data = loginSchema.parse(input);
      const user = repository.findUserByEmail(data.identifier) ?? repository.findUserByUsername(data.identifier);
      const passwordHash = user?.passwordHash ?? await dummyHash;
      const passwordMatches = await bcrypt.compare(data.password, passwordHash);
      if (!user || !passwordMatches || user.status !== "Active") {
        throw new AuthError(authContent.apiErrors.invalidCredentials, 401, "INVALID_CREDENTIALS");
      }

      const timestamp = now();
      const ttl = lifetimeMs ?? (data.remember ? 14 * DAY_MS : DAY_MS);
      const expiresAt = timestamp + ttl;
      const sessionToken = signSessionToken(user.id, timestamp, expiresAt, jwtSecret);

      return { user: toPublicUser(user), sessionToken, expiresAt };
    },

    getCurrentUser(sessionToken: string | undefined): PublicUser | null {
      const userId = verifySessionToken(sessionToken, jwtSecret, now());
      if (!userId) return null;
      const user = repository.findUserById(userId);
      if (!user || user.status !== "Active") {
        return null;
      }
      return toPublicUser(user);
    },

    listUsers(): PublicUser[] {
      return repository.listUsers().map(toPublicUser);
    },
  };
}

export type AuthService = ReturnType<typeof createAuthService>;
