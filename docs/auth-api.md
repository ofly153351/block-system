# Authentication API

All endpoints are implemented with Next.js App Router Route Handlers in this application. Requests use JSON; the signed JWT is carried only in the HttpOnly cookie and is never returned in a JSON body.

## Shared behavior

- JSON responses use `Cache-Control: no-store`.
- Role values are plain text: `user`, `superadmin`, `editor`, and `viewer`.
- Mutating requests (`POST`) require an `Origin` header whose origin exactly matches the request URL origin. Missing, malformed, or cross-origin values receive `403 ORIGIN_FORBIDDEN`.
- `POST` requests require `Content-Type: application/json`. Request bodies are limited to 16 KiB.
- Error responses use this envelope:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Please check the submitted fields.",
    "fields": {
      "email": "Enter a valid email address."
    }
  }
}
```

`fields` is omitted when an error does not belong to a specific input.

## `GET /api/users` and `POST /api/users`

These workspace user-management operations require an active Super Admin session in the `block_system_session` cookie. `POST` also requires a same-origin `Origin` header.

`GET /api/users` returns every workspace user's safe profile, including `name`, `username`, `email`, `role`, `status`, and `createdAt`. Passwords and password hashes are never returned.

`POST /api/users` creates an active user and accepts:

```json
{
  "name": "Priya Nair",
  "username": "priya.nair",
  "email": "priya@example.com",
  "password": "secure-pass-9",
  "role": "user"
}
```

`name` is required (1–100 characters); `username` is required (3–30 letters, numbers, periods, underscores, or hyphens) and is case-insensitively unique; `email` must be a valid, case-insensitively unique email; `password` follows the registration password rules; `role` must be one of `user`, `superadmin`, `editor`, or `viewer`. Email and username are normalized to lowercase, and status is assigned as `Active` by the server.

Success returns `201 Created` with `{ "user": { ...safe profile } }`. Validation returns `400 VALIDATION_ERROR`; duplicate email or username returns `409 EMAIL_EXISTS` or `409 USERNAME_EXISTS`; missing/invalid authentication returns `401 UNAUTHENTICATED`; a non-Super Admin receives `403 FORBIDDEN`.

## `POST /api/auth/register`

Create an account. Authentication is not required. The server always assigns `user` and `Active`; role/status fields are not accepted from callers.

### Request

Headers: `Content-Type: application/json`, `Accept: application/json`, and same-origin `Origin`.

```json
{
  "name": "Riley Editor",
  "email": "Riley@example.com",
  "password": "secure-pass-9",
  "termsAccepted": true
}
```

Validation:

- `name`: required, trimmed, 1–100 characters; it is also the account's initial username and must be case-insensitively unique. The stored username is lowercased.
- `email`: required, valid email, maximum 254 characters; normalized to lowercase before lookup and storage.
- `password`: 8–72 characters, at least one number or one of `!@#$%^&*(),.?\":{}|<>_-+=`, and at most 72 UTF-8 bytes for bcrypt compatibility.
- `termsAccepted`: must be `true`.
- Unknown fields (including `role` and `status`) are rejected.

### Success — `201 Created`

```json
{
  "user": {
    "id": "c4967b12-77fc-4da5-baf5-e38ed1c8515f",
    "name": "Riley Editor",
    "username": "riley editor",
    "email": "riley@example.com",
    "role": "user",
    "status": "Active",
    "createdAt": 1797312000000
  }
}
```

Registration does not create a login token. After successful registration, the UI shows a toast and redirects to `/login`; email verification is not implemented because no email delivery provider is configured.

### Errors

- `400 VALIDATION_ERROR` — invalid, missing, or unknown fields. `error.fields` identifies input errors.
- `403 ORIGIN_FORBIDDEN` — missing, malformed, or cross-origin `Origin`.
- `409 EMAIL_EXISTS` — normalized email is already registered.
- `409 USERNAME_EXISTS` — normalized username is already registered.
- `413 PAYLOAD_TOO_LARGE` — body exceeds 16 KiB.
- `415 UNSUPPORTED_MEDIA_TYPE` — request is not JSON.
- `429 RATE_LIMITED` — registration rate limit exceeded; includes `Retry-After` in seconds.
- `500 REGISTRATION_FAILED` — unexpected server failure.

## `POST /api/auth/login`

Authenticate an active account and issue a signed JWT. The endpoint returns the same `401 INVALID_CREDENTIALS` response for unknown emails, incorrect passwords, and inactive accounts.

### Request

Headers: `Content-Type: application/json`, `Accept: application/json`, and same-origin `Origin`.

```json
{
  "email": "riley@example.com",
  "password": "secure-pass-9",
  "remember": true
}
```

`email` is normalized to lowercase. `password` must be 8–72 characters and at most 72 UTF-8 bytes. `remember` is optional and defaults to `false`.

### Success — `200 OK`

```json
{
  "user": {
    "id": "c4967b12-77fc-4da5-baf5-e38ed1c8515f",
    "name": "Riley Editor",
    "username": "riley editor",
    "email": "riley@example.com",
    "role": "user",
    "status": "Active",
    "createdAt": 1797312000000
  }
}
```

The response also sets the `block_system_session` cookie containing an HS256-signed JWT. The JWT contains the user ID and standard issue/expiry claims, but no role; the server reads the current user and role from SQLite on each authenticated request. No password hash or JWT is returned in the JSON body.

### Errors

- `400 VALIDATION_ERROR` — invalid or unknown fields.
- `401 INVALID_CREDENTIALS` — credentials are invalid or the account is inactive.
- `403 ORIGIN_FORBIDDEN` — missing, malformed, or cross-origin `Origin`.
- `413 PAYLOAD_TOO_LARGE` — body exceeds 16 KiB.
- `415 UNSUPPORTED_MEDIA_TYPE` — request is not JSON.
- `429 RATE_LIMITED` — login rate limit exceeded; includes `Retry-After` in seconds.
- `500 LOGIN_FAILED` — unexpected server failure.

## `GET /api/auth/me`

Return the current authenticated user's safe profile. The `block_system_session` cookie is required.

### Success — `200 OK`

```json
{
  "user": {
    "id": "c4967b12-77fc-4da5-baf5-e38ed1c8515f",
    "name": "Riley Editor",
    "username": "riley editor",
    "email": "riley@example.com",
    "role": "user",
    "status": "Active",
    "createdAt": 1797312000000
  }
}
```

### Errors

- `401 UNAUTHENTICATED` — cookie is missing, invalid, expired, or belongs to a deactivated account.

Expired or invalid JWTs are rejected when checked. Password hashes and token contents are never included in the profile response.

## `POST /api/auth/logout`

Clear the current browser's JWT cookie. Authentication is not required, so missing or expired cookies are safe to log out. Because the JWT is stateless, logout cannot revoke a copied token; it remains valid until expiration unless the user is deactivated/deleted or the signing secret is rotated.

### Request

Send a same-origin `Origin` header. No JSON body is required. The browser sends its cookie automatically for same-origin requests.

### Success — `200 OK`

```json
{
  "success": true
}
```

The response expires `block_system_session` immediately using the same `Path=/`, `HttpOnly`, `SameSite=Lax`, and environment-appropriate `Secure` attributes. This clears the token from that browser but does not invalidate a copy of the JWT elsewhere.

### Errors

- `403 ORIGIN_FORBIDDEN` — missing, malformed, or cross-origin `Origin`.

## Cookie and session behavior

| Attribute | Value |
|---|---|
| Name | `block_system_session` |
| `HttpOnly` | `true` |
| `Secure` | `true` in production; `false` in local development |
| `SameSite` | `Lax` |
| `Path` | `/` |
| Normal JWT lifetime | 24 hours; `Expires` is set to the token expiry (no `Max-Age`) |
| Remembered JWT lifetime | 14 days; cookie has matching `Max-Age` and `Expires` |

The server signs JWTs using HS256 and a secret from `AUTH_JWT_SECRET` (minimum 32 UTF-8 bytes). Generate a deployment secret with `openssl rand -hex 32`; keep the same secret across application restarts and instances, and never commit it. Every current-user check verifies the signature, issuer, audience, issue/expiry times, then loads the user from SQLite and checks that the account is still active. Deactivating or deleting a user blocks their JWT on the next request. Rotating the secret invalidates all existing JWTs.

There is no per-token server-side revocation after logout. Keep this trade-off in mind for shared devices and token compromise; use a shorter token lifetime or restore server-side revocation if immediate individual logout is required.

## Persistence, rate limiting, and deployment

- Storage uses `better-sqlite3` behind the auth repository/service layer. The default database is `data/auth.sqlite` relative to the process working directory. `AUTH_DATABASE_PATH` may provide an absolute path or a path relative to the `data/` directory; `:memory:` is intended for tests only. The database retains users and password hashes; JWTs and rate-limit counters are not stored in SQLite.
- Schema migrations run transactionally on repository initialization. Version 1 preserves `users` and drops the legacy `sessions` and `auth_rate_limits` tables; version 3 adds a case-insensitively unique nullable `username` column for admin-managed accounts. Existing/public-registration accounts continue to use their `name` as the username fallback. Back up and protect the database file because it contains password hashes and user data.
- Routes use the Node.js runtime; this implementation is not Edge-compatible. SQLite persistence requires a durable filesystem. An ephemeral serverless filesystem loses the database on restart, and multiple independent instances do not share one file; use a durable single-host volume or replace the repository with a shared database before such deployment.
- Login is limited to 10 requests per 15 minutes per client-address bucket; registration to 5 per hour. Rate-limit counters are held in a bounded process-local map, so they reset on restart and are not shared across instances. When the bucket map is full, new addresses are temporarily rejected rather than evicting active limits. For multi-instance production, enforce limits at a trusted edge/reverse proxy. The bucket key is SHA-256 hashed. The app reads `x-real-ip`, then the first `x-forwarded-for` address; production reverse proxies must overwrite/normalize these headers, and the app origin must not be directly reachable by untrusted clients. Next.js `NextRequest` does not expose the peer IP in this version, so the app cannot independently verify forwarded-address headers. If no address header exists, requests share the `unknown` bucket.
- The `proxy.ts` check is only an early redirect for missing cookies. Protected pages also validate the session with the auth service at request time; role authorization for `/admin/users` is performed server-side. Do not use cookie presence or a client-supplied role as authorization.
- No email provider, email verification, or password reset is configured. Super Admins can create and list workspace users through `/api/users`; account credentials must be shared with the new user through a secure channel.
