# RBAC, User Management, Pages & Sharing API Plan

This plan was reviewed against the existing App Router source before implementation. Existing auth endpoints remain unchanged. No route conflicts were found: the current API tree contains `/api/auth/*` and `/api/users`; the proposed `/api/pages`, `/api/pages/[id]`, and `/api/public/[slug]` paths are new. Next.js 16 Route Handlers support the required methods and promised `params` (`node_modules/next/dist/docs/app/api-reference/file-conventions/route.md`).

## Account and persistence rules

- Persist account role values as `SUPER_ADMIN` and `GENERAL_USER`; migrate `superadmin` to `SUPER_ADMIN` and `user`/`editor`/`viewer` to `GENERAL_USER`.
- Persist page-sharing values as `EDITOR` and `VIEWER`; page owner is represented by `pages.owner_id`, not an ordinary share.
- Add a per-user session version and soft-deletion timestamp. JWTs carry the version; session resolution compares it with the database so account deletion/deactivation invalidates existing cookies server-side.
- Add pages with owner, title, unique slug, publication status, timestamps, and soft-deletion state. Add unique `(page_id, user_id)` share rows with permission and timestamps. Keep owner rows and share rows when an account is deactivated or soft-deleted.
- Soft-delete pages and remove their shares in the same transaction. Only non-deleted pages are listable or public.

## Endpoints

| Method and path | Responsibility | Authorization |
|---|---|---|
| `POST /api/auth/register` | Existing registration; continue assigning `GENERAL_USER`. | Public, same-origin. |
| `POST /api/auth/login` | Existing login; issue version-bound JWT. | Public, same-origin. |
| `GET /api/auth/me` | Return current safe profile and account role. | Active authenticated account. |
| `POST /api/auth/logout` | Clear browser cookie; no substitute for server-side version invalidation. | Same-origin. |
| `GET /api/users` | Search/filter/paginate user directory; include safe profile, role, status, timestamps. | `SUPER_ADMIN`. |
| `POST /api/users` | Create account with name, username, email, password, account role, and status. | `SUPER_ADMIN`. |
| `PATCH /api/users/[id]` | Update name, username, email, account role, or active status; enforce last-active-admin invariant and revoke sessions for access changes. | `SUPER_ADMIN`. |
| `DELETE /api/users/[id]` | Soft-delete account, preserving referenced pages and shares; enforce last-active-admin invariant. | `SUPER_ADMIN`. |
| `GET /api/pages` | Paginate pages visible to the caller; general users see owned/shared records, Super Admin sees management metadata for all records. Supports search, owner and publication filters. | Active authenticated account. |
| `POST /api/pages` | Create a page; creator becomes owner. Accept title and optional validated slug. | `GENERAL_USER` or `SUPER_ADMIN`. |
| `GET /api/pages/[id]` | Return safe page metadata and the caller's explicit page permission, if any. Super Admin receives management metadata but no implicit content permission. | Owner, explicit `EDITOR`/`VIEWER`, or `SUPER_ADMIN` for metadata. |
| `PATCH /api/pages/[id]` | Rename/update slug. | Owner or `SUPER_ADMIN`. |
| `DELETE /api/pages/[id]` | Soft-delete page and clean up share rows transactionally. | Owner or `SUPER_ADMIN`. |
| `GET /api/pages/[id]/share-candidates` | Search active, non-deleted accounts eligible to be shared with; never expose the full directory. | Owner or `SUPER_ADMIN`. |
| `GET /api/pages/[id]/shares` | List collaborators for page management. | Owner or `SUPER_ADMIN`. |
| `POST /api/pages/[id]/shares` | Create an `EDITOR` or `VIEWER` grant; reject owner-self and duplicate grants. | Owner or `SUPER_ADMIN`. |
| `PATCH /api/pages/[id]/shares/[userId]` | Change an existing grant between `EDITOR` and `VIEWER`. | Owner or `SUPER_ADMIN`. |
| `DELETE /api/pages/[id]/shares/[userId]` | Revoke a grant. | Owner or `SUPER_ADMIN`. |
| `PATCH /api/pages/[id]/publication` | Publish/unpublish, generating or validating a unique slug. | Owner or `SUPER_ADMIN`. |
| `GET /api/public/[slug]` | Resolve published, non-deleted page metadata only; no blocks or private user/share data exist in this task. | Public. |

List endpoints use bounded offset/limit pagination with stable ordering and return `nextOffset` or `null`. Client query keys include filters; changing a filter resets pagination. Page-content authorization remains a separate reusable policy: only explicit `OWNER`, `EDITOR`, or `VIEWER` grants it; Super Admin does not receive an implicit page permission.

## Route/UI implications

- `/admin/users` remains the Super Admin user screen.
- `/admin/pages` remains the Super Admin management screen.
- `/pages` becomes the authenticated General User page list; no role segment is used as authorization.
- `/p/[slug]` is public and returns a not-found result for unpublished/deleted pages.
- No Block Editor, block schema, block API, or block renderer is part of this change. The public route exposes page metadata only and leaves actual content rendering for the later Editor task.
