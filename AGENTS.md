# AGENT.md — SlateCMS Engineering Instructions

## 1. Project Overview

SlateCMS is a block-based CMS for editorial teams, technical writers, and workspace administrators.

**Core entities:** Page, Block, User, and Page Permissions.

**Supported blocks:** Heading, Text, Checklist, Toggle, Image.

Before modifying UI, read `DESIGN.md` and `tailwind.config.js`. Follow the existing components and design tokens.

## 2. Design System

- Follow `DESIGN.md` for colors, typography (`Mulish`, `Geist`, `Geist Mono`), spacing, borders, and components.
- Use the existing 4px spacing scale and Tailwind design tokens.
- Avoid arbitrary colors, unnecessary inline styles, gradients, and decorative UI.
- Keep interfaces clean, consistent, and professional.
- Provide visible focus states and accessible controls.
- Verify desktop (1280px) and mobile (390px) layouts where applicable.

## 3. Roles & Permissions

| Role | Permissions |
|---|---|
| `superadmin` | Manage all users and pages. |
| `user` | Create, edit, publish, delete, and share owned pages. |
| `editor` | Edit pages shared with Editor permission. |
| `viewer` | Read-only access to permitted pages. |

Persist role values as the plain text strings `user`, `superadmin`, `editor`, and `viewer`.

**Rules:**
- Page owners can share pages with Editor or Viewer permissions.
- Enforce permissions in both UI and API. Hiding buttons alone is not authorization.
- Viewers must never see editing controls, drag handles, insert buttons, or publishing actions.
- `superadmin` can access all workspace pages and user management.
- `user` must not access User Management.
- Published pages must support public read-only access through `/p/:slug`.

## 4. Authentication & Validation

- Follow existing authentication and session architecture.
- Validate all user input on both client and server.
- Show inline field errors and clear form-level feedback.
- Preserve entered values when validation fails.
- Register validation: required name, unique email, password (8+ characters and at least one number or symbol), confirmation, and terms acceptance.
- Disable submit buttons and show loading states during requests.
- Never trust client-side validation or role information for authorization.

## 5. Block Editor & Tree Management

**Editor:** `screens/block-editor-clean/BlockEditorClean.html`

Supported blocks:
1. Heading (H1/H2/H3)
2. Text
3. Checklist
4. Toggle (nested blocks, maximum depth: 3)
5. Image (upload progress and optional caption)

**Editing behavior:**
- Support inline editing, block insertion, deletion, undo, and drag-and-drop.
- Support adding blocks through `+` controls and `/` commands.
- Allow moving blocks into and out of Toggle containers.
- Prevent circular references and moving a Toggle into its own descendants.
- Preserve block order and parent-child relationships.
- Use plain text content unless a specific block requires structured data.
- Viewer renders blocks without editing functionality.

**Data integrity:**
- Use stable block IDs.
- Keep tree operations predictable and independently testable.
- Deleting a parent must handle its descendants correctly.
- Validate block type, parent, depth, and ordering before saving.
- Never silently overwrite conflicting changes.

## 6. State Management & Performance

Use the simplest architecture that meets the requirements.

- **TanStack Query:** Server state, fetching, caching, mutations, and retry handling.
- **Zustand or existing state solution:** Local editor state and block updates.
- **TanStack Virtual:** Use only when profiling shows DOM rendering is a bottleneck.
- **dnd-kit:** Drag-and-drop interactions.

**Performance rules:**
- Avoid re-rendering the entire editor when one block changes.
- Isolate block state and subscriptions where practical.
- Use stable component props and callbacks.
- Avoid rebuilding or traversing the entire block tree on every keystroke.
- Do not introduce virtualization prematurely; verify compatibility with focus, selection, nested blocks, and drag-and-drop.
- Profile before optimizing. Do not rewrite working architecture without evidence.

## 7. Auto-Save & Data Persistence

- Debounce saves; never send an API request for every keystroke.
- Save only changed blocks when supported by the API.
- Show `Saving...`, `Saved`, and `Save failed` states.
- Preserve unsaved content when requests fail.
- Provide retry without losing user changes.
- Handle HTTP 409 conflicts explicitly. Never silently overwrite newer data.
- Use page/block versioning or equivalent concurrency protection.
- Persist data through the existing storage layer. Mock data must survive refresh and application restart when persistence is required.
- Keep storage implementation replaceable without coupling editor components to a specific database.

## 8. Testing Requirements

Use the existing test framework where available.

**Unit Tests:**
- Block CRUD, reorder, move, nest, and unnest.
- Parent-child relationships and maximum nesting depth.
- Circular reference prevention.
- Descendant deletion and tree consistency.
- Permission checks and validation.

**Component Tests:**
- Inline editing and block insertion.
- Toggle and nested block interactions.
- Checklist and image upload states.
- Drag-and-drop, delete, and undo.
- Auto-save, retry, and conflict handling.
- Viewer read-only behavior.

**Performance Checks:**
- Test with 100, 300, and 500 blocks.
- Check typing responsiveness, unnecessary re-renders, scrolling, and drag-and-drop.
- Ensure no content loss during editing or saving.

## 9. API Contract

Use only the following API endpoints. Do not invent additional routes or change endpoint responsibilities without explicit approval.

| Method | Endpoint | Responsibility |
|---|---|---|
| POST | `/api/auth/register` | Register account |
| POST | `/api/auth/login` | Authenticate user |
| GET / POST | `/api/pages` | List pages / Create page |
| GET / PATCH / DELETE | `/api/pages/:id` | Get page with blocks as a tree / Update page / Delete page |
| POST | `/api/pages/:id/blocks` | Add block (`type`, `content`, `parent_id`, `after_id`) |
| PATCH | `/api/blocks/:id` | Update block (`content`, `version`) |
| POST | `/api/blocks/:id/move` | Move block (`parent_id`, `after_id`, `version`) |
| DELETE | `/api/blocks/:id` | Delete block and its descendants |
| POST | `/api/uploads` | Upload image |
| GET / POST | `/api/users` | List users / create a user (`superadmin`) |
| PATCH | `/api/users/:id` | Update user (`superadmin`) |
| GET | `/api/public/:slug` | Retrieve a published page for public read-only access |

### API Rules

- Treat this endpoint list as the complete API contract. Do not create alternative endpoints.
- Follow existing request and response schemas. Inspect implementation or API documentation before making assumptions.
- `GET /api/pages/:id` must provide the page and its blocks in tree structure.
- Block insertion and movement must preserve ordering and parent-child relationships.
- `parent_id` identifies the destination parent; `after_id` identifies the sibling after which the block should be inserted. Follow the existing API behavior for `null` values.
- Enforce the maximum Toggle nesting depth of 3 and prevent circular references.
- Block updates and moves must include `version`.
- If the submitted version does not match the current version, return HTTP 409. The client must preserve unsaved changes and notify the user. Never silently overwrite conflicting data.
- Deleting a block must also delete its descendants.
- Public endpoints must expose published content only and must not expose editing controls or private data.
- Enforce authentication and role-based authorization on protected endpoints.
- `GET /api/users` and `POST /api/users` require an active `superadmin` session. User creation accepts unique `username`, unique `email`, `password`, and `role`; the server uses the normalized username as the display name, assigns `Active` status, and never returns password data.
- Handle loading, validation, empty, success, network error, and conflict states in the UI.

## 10. Implementation Rules

1. Inspect existing files, components, APIs, and data models before changing anything.
2. Reuse existing architecture and dependencies whenever possible.
3. Do not invent filenames, API routes, schemas, or business rules.
4. Avoid unnecessary abstractions, dependencies, and large rewrites.
5. Keep changes scoped to the requested task.
6. Run relevant tests and verify affected screens before reporting completion.
7. Report changed files, implementation details, and test results accurately.
8. Keep reusable feature types, including form values and API types, in the feature's central `types.ts`; import them into components instead of redeclaring local types. Use `.ts` for files without JSX and `.tsx` only when JSX is present.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
