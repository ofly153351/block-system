import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  LOGIN_RATE_LIMIT,
  LOGIN_RATE_WINDOW_MS,
  REGISTER_RATE_LIMIT,
  REGISTER_RATE_WINDOW_MS,
} from "../../features/auth/constants";
import { authContent } from "../../features/auth/content";

const NO_STORE = { "Cache-Control": "no-store" };
const MAX_BODY_BYTES = 16 * 1024;
const MAX_RATE_LIMIT_BUCKETS = 50_000;

export function jsonResponse(body: unknown, status = 200, headers: HeadersInit = {}) {
  return NextResponse.json(body, { status, headers: { ...NO_STORE, ...headers } });
}

export function jsonError(status: number, code: string, message: string, fields?: Record<string, string>, headers: HeadersInit = {}) {
  return jsonResponse({ error: { code, message, ...(fields ? { fields } : {}) } }, status, headers);
}

export function sameOriginError(request: NextRequest) {
  const origin = request.headers.get("origin");
  try {
    if (origin && new URL(origin).origin === new URL(request.url).origin) return null;
  } catch {
    // Invalid Origin values are rejected below.
  }
  return jsonError(403, "ORIGIN_FORBIDDEN", authContent.apiErrors.originForbidden);
}

export async function readJsonBody(request: NextRequest): Promise<{ ok: true; body: unknown } | { ok: false; response: NextResponse }> {
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    return { ok: false, response: jsonError(415, "UNSUPPORTED_MEDIA_TYPE", authContent.apiErrors.unsupportedMediaType) };
  }
  const contentLength = Number(request.headers.get("content-length") || 0);
  if (contentLength > MAX_BODY_BYTES) {
    return { ok: false, response: jsonError(413, "PAYLOAD_TOO_LARGE", authContent.apiErrors.payloadTooLarge) };
  }
  try {
    const reader = request.body?.getReader();
    const chunks: Uint8Array[] = [];
    let bodyBytes = 0;

    if (reader) {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        bodyBytes += value.byteLength;
        if (bodyBytes > MAX_BODY_BYTES) {
          void reader.cancel().catch(() => undefined);
          return { ok: false, response: jsonError(413, "PAYLOAD_TOO_LARGE", authContent.apiErrors.payloadTooLarge) };
        }
        chunks.push(value);
      }
    }

    const bytes = new Uint8Array(bodyBytes);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    const text = new TextDecoder().decode(bytes);
    return { ok: true, body: JSON.parse(text) as unknown };
  } catch {
    return { ok: false, response: jsonError(400, "INVALID_JSON", authContent.apiErrors.invalidJson) };
  }
}

export function zodFields(issues: ReadonlyArray<{ path: PropertyKey[]; message: string }>) {
  const fields: Record<string, string> = {};
  for (const issue of issues) {
    const field = issue.path.join(".") || "form";
    fields[field] ??= issue.message;
  }
  return fields;
}

function clientAddress(request: NextRequest) {
  const realIp = request.headers.get("x-real-ip")?.trim();
  const forwardedIp = request.headers.get("x-forwarded-for")?.split(",", 1)[0]?.trim();
  return (realIp || forwardedIp || "unknown").slice(0, 128);
}

function tooManyRequests(retryAfterSeconds: number) {
  return jsonError(429, "RATE_LIMITED", authContent.apiErrors.rateLimited, undefined, {
    "Retry-After": String(retryAfterSeconds),
  });
}

export function createRateLimiter(maxBuckets = MAX_RATE_LIMIT_BUCKETS) {
  const rateLimitBuckets = new Map<string, { attempts: number; resetAt: number }>();
  let rateLimitRequests = 0;

  return function rateLimitResponse(request: NextRequest, kind: "login" | "register") {
    const key = createHash("sha256").update(`${kind}:${clientAddress(request)}`).digest("hex");
    const limit = kind === "login" ? LOGIN_RATE_LIMIT : REGISTER_RATE_LIMIT;
    const windowMs = kind === "login" ? LOGIN_RATE_WINDOW_MS : REGISTER_RATE_WINDOW_MS;
    const now = Date.now();
    const bucketKey = `${kind}:${key}`;

    rateLimitRequests += 1;
    if (rateLimitRequests % 128 === 0 || rateLimitBuckets.size >= maxBuckets) {
      for (const [existingKey, bucket] of rateLimitBuckets) {
        if (bucket.resetAt <= now) rateLimitBuckets.delete(existingKey);
        if (rateLimitBuckets.size < maxBuckets) break;
      }
    }

    const current = rateLimitBuckets.get(bucketKey);
    if (!current && rateLimitBuckets.size >= maxBuckets) {
      let earliestResetAt = Number.POSITIVE_INFINITY;
      for (const bucket of rateLimitBuckets.values()) {
        earliestResetAt = Math.min(earliestResetAt, bucket.resetAt);
      }
      const retryAfterSeconds = Math.max(1, Math.ceil((earliestResetAt - now) / 1000));
      return tooManyRequests(retryAfterSeconds);
    }
    if (!current || current.resetAt <= now) {
      rateLimitBuckets.set(bucketKey, { attempts: 1, resetAt: now + windowMs });
      return null;
    }
    if (current.attempts < limit) {
      current.attempts += 1;
      return null;
    }

    const retryAfterSeconds = Math.max(1, Math.ceil((current.resetAt - now) / 1000));
    return tooManyRequests(retryAfterSeconds);
  };
}

export const rateLimitResponse = createRateLimiter();
