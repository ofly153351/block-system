import type { LoginInput, RegisterInput } from "../schemas";
import { authContent } from "../content";
import type { AuthApiErrorBody, AuthUser } from "../types";

export class AuthApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly fields: Record<string, string> = {},
  ) {
    super(message);
    this.name = "AuthApiError";
  }
}

interface AuthEnvelope {
  user: AuthUser;
}

async function requestAuth<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      ...init,
      credentials: "same-origin",
      cache: "no-store",
      headers: {
        Accept: "application/json",
        ...(init?.body ? { "Content-Type": "application/json" } : {}),
        ...init?.headers,
      },
    });
  } catch {
    throw new AuthApiError(0, "NETWORK_ERROR", authContent.apiErrors.networkError);
  }

  let payload: { error?: AuthApiErrorBody; user?: AuthUser } | undefined;
  try {
    payload = await response.json() as typeof payload;
  } catch {
    payload = undefined;
  }

  if (!response.ok) {
    const error = payload?.error;
    throw new AuthApiError(
      response.status,
      error?.code ?? "REQUEST_FAILED",
      error?.message ?? authContent.apiErrors.requestFailed,
      error?.fields,
    );
  }

  return payload as T;
}

function requireUser(envelope: AuthEnvelope) {
  if (!envelope?.user || (envelope.user.role !== "GENERAL_USER" && envelope.user.role !== "SUPER_ADMIN")) {
    throw new AuthApiError(502, "INVALID_RESPONSE", authContent.apiErrors.invalidResponse);
  }
  return envelope.user;
}

export const authApi = {
  async register(input: RegisterInput): Promise<AuthUser> {
    const result = await requestAuth<AuthEnvelope>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(input),
    });
    return requireUser(result);
  },

  async login(input: LoginInput): Promise<AuthUser> {
    const result = await requestAuth<AuthEnvelope>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(input),
    });
    return requireUser(result);
  },

  async currentUser(): Promise<AuthUser> {
    const result = await requestAuth<AuthEnvelope>("/api/auth/me");
    return requireUser(result);
  },

  async logout(): Promise<void> {
    await requestAuth<{ success: boolean }>("/api/auth/logout", { method: "POST" });
  },
};
