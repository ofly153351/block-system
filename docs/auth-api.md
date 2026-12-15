# Authentication API

All endpoints are implemented with Next.js App Router Route Handlers in this application. Requests use JSON; the session token is carried only in the HttpOnly cookie and is never returned in a JSON body.

## Shared behavior

- JSON responses use `Cache-Control: no-store`.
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

## `POST /api/auth/register`

Create an account. Authentication is not required. The server always assigns `General User` and `Active`; role/status fields are not accepted from callers.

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

- `name`: required, trimmed, 1–100 characters.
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
    "email": "riley@example.com",
    "role": "General User",
    "status": "Active",
    "createdAt": 1797312000000
  }
}
```

Registration does not create a login session. The UI reports account creation; email verification is not implemented because no email delivery provider is configured.

### Errors

- `400 VALIDATION_ERROR` — invalid, missing, or unknown fields. `error.fields` identifies input errors.
- `403 ORIGIN_FORBIDDEN` — missing, malformed, or cross-origin `Origin`.
- `409 EMAIL_EXISTS` — normalized email is already registered.
- `413 PAYLOAD_TOO_LARGE` — body exceeds 16 KiB.
- `415 UNSUPPORTED_MEDIA_TYPE` — request is not JSON.
- `429 RATE_LIMITED` — registration rate limit exceeded; includes `Retry-After` in seconds.
- `500 REGISTRATION_FAILED` — unexpected server failure.

## `POST /api/auth/login`

Authenticate an active account and create a server-managed session. The endpoint returns the same `401 INVALID_CREDENTIALS` response for unknown emails, incorrect passwords, and inactive accounts.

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
    "email": "riley@example.com",
    "role": "General User",
    "status": "Active",
    "createdAt": 1797312000000
  }
}
```

The response also sets the `block_system_session` cookie. No password hash or raw session token is returned. A successful login revokes any previous session token presented in the request cookie before setting the new one.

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
    "email": "riley@example.com",
    "role": "General User",
    "status": "Active",
    "createdAt": 1797312000000
  }
}
```

### Errors

- `401 UNAUTHENTICATED` — cookie is missing, invalid, expired, or belongs to a deactivated account.

Expired sessions are removed when checked. Password hashes and session data are never included in the profile.

## `POST /api/auth/logout`

Invalidate the current server-side session and clear the session cookie. Authentication is not required, so missing or already-expired sessions are safe to log out.

### Request

Send a same-origin `Origin` header. No JSON body is required. The browser sends its cookie automatically for same-origin requests.

### Success — `200 OK`

```json
{
  "success": true
}
```

The response expires `block_system_session` immediately using the same `Path=/`, `HttpOnly`, `SameSite=Lax`, and environment-appropriate `Secure` attributes.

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
| Normal server-side lifetime | 24 hours; `Expires` is set to the server session expiry (no `Max-Age`) |
| Remembered lifetime | 14 days; cookie has matching `Max-Age` and `Expires` |

The server creates a cryptographically random 32-byte token and stores only its SHA-256 hash in SQLite. Every current-user check verifies the token hash, server-side expiry, and active account status. Logout deletes the server-side session. Successful reauthentication rotates the token and revokes the session represented by the incoming cookie.

## Persistence, rate limiting, and deployment

- Storage uses `better-sqlite3` behind the auth repository/service layer. The default database is `data/auth.sqlite` relative to the process working directory. `AUTH_DATABASE_PATH` may provide an absolute path or a path relative to the `data/` directory; `:memory:` is intended for tests only.
- SQLite WAL mode, foreign-key enforcement, and a busy timeout are enabled. The default data directory is created with owner-only permissions. Back up and protect the database file because it contains password hashes and session hashes.
- Routes use the Node.js runtime; this implementation is not Edge-compatible. SQLite persistence requires a durable filesystem. An ephemeral serverless filesystem loses the database on restart, and multiple independent instances do not share one file; use a durable single-host volume or replace the repository with a shared database before such deployment.
- Login is limited to 10 requests per 15 minutes per client-address bucket; registration to 5 per hour. Rate-limit records persist in SQLite. The bucket key is SHA-256 hashed. The app reads `x-real-ip`, then the first `x-forwarded-for` address; production reverse proxies must overwrite/normalize these headers. If no address header exists, requests share the `unknown` bucket.
- The `proxy.ts` check is only an early redirect for missing cookies. Protected pages also validate the session with the auth service at request time; role authorization for `/admin/users` is performed server-side. Do not use cookie presence or a client-supplied role as authorization.
- No email provider, email verification, password reset, or user-management API is configured by these auth endpoints.
