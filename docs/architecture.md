# CardForge Backend — Architecture

This document explains how the backend is organized and the rules we follow
when adding new features. The goal is that any developer can open a module and
understand it without prior context.

## Folder layout

```
src/
  app.ts                  Express app: middleware, routes, 404, error handler
  server.ts               Starts the HTTP server and manages shutdown
  config/
    env.ts                Validated environment variables (single source)
    prisma.ts             Prisma client with the PostgreSQL driver adapter
    auth.ts               Auth-related values derived from env
  shared/                 Cross-cutting code used by multiple modules
    errors/               AppError, error middleware, Prisma error mapping
    http/                 async handler, response helpers, pagination, uploads
    security/             JWT, password hashing, auth middleware, RBAC
    storage/              File storage interface + local driver
    attachments/          Attachment upload/delete/download helpers
    address/              Shared address find-or-create logic
    images/               Image processing (sharp)
    mail/                 Mailer interface + console/SMTP drivers
  modules/                One folder per business domain
    auth/                 Signup (OTP), login, refresh, logout, invites
    users/                Team list, invites, roles, status
    tenants/              Current tenant profile
    reference/            Organization types, countries, states
    organizations/        Organizations and contact persons
    custom-fields/        Per-organization custom field definitions
    people/               People records with photos
    membership-types/     Tenant-defined membership categories
    memberships/          Person ↔ organization memberships + custom data
    templates/            Card templates and immutable versions
    cards/                Issued cards, snapshots, SVG/PDF rendering
    attachments/          Authenticated file downloads
tests/                    Vitest + Supertest tests
prisma/                   Schema, migrations, seed scripts
docs/                     This documentation
```

Every module contains the same four files:

```
<domain>.routes.ts       Express router + middleware
<domain>.controller.ts   HTTP only: validate input, call service, send response
<domain>.service.ts      Business rules + Prisma. Never imports Express.
<domain>.schema.ts       Zod schemas and inferred types
```

## Request flow

```
route -> controller -> service -> Prisma
             |            |
          zod parse    throws AppError
             |            |
        error middleware -> JSON envelope
```

- **Controllers must not contain business logic.** They parse the request,
  call a service, and send the result.
- **Services must not know about HTTP.** They accept plain typed input, receive
  `tenantId` when the data is tenant-owned, and throw `AppError` for expected
  failures.
- **Zod is the source of truth for input types.** Controllers call
  `schema.parse(...)`; validation errors are handled globally.

## Response envelope

Every successful response:

```json
{ "data": { ... } }
```

Lists add pagination metadata:

```json
{ "data": [ ... ], "meta": { "page": 1, "limit": 20, "total": 42 } }
```

Every error:

```json
{
  "error": {
    "code": "ORGANIZATION_NOT_FOUND",
    "message": "The organization could not be found.",
    "details": []
  }
}
```

`details` is only present for validation errors.

Use `sendData()` / `sendPage()` from `shared/http/response.ts`.

## Tenancy rules

- The authenticated request exposes `req.auth = { userId, tenantId }`.
- Every tenant-owned record must be read or written with its `tenantId`.
- Never use `findUnique({ where: { id } })` on a tenant-owned table. Use
  `findFirst({ where: { id, tenantId } })` so an id from another tenant cannot
  be accessed.
- When linking records (for example a membership to a person), verify that
  every referenced record belongs to the same tenant.
- Reference tables (`organization_types`, `countries`, `states`) are global and
  are the only tables without a `tenant_id`.

## Errors

- Throw `new AppError(statusCode, CODE, message)` for expected failures.
- Database uniqueness and foreign-key errors are mapped automatically in
  `shared/errors/prisma-errors.ts`.
- Unexpected errors become `500 INTERNAL_SERVER_ERROR` and are logged.

## Pagination

List endpoints accept `page` (default 1) and `limit` (default 10, max 100).
Use `toPrismaPagination()` and return `sendPage()` with `{ page, limit, total }`.

## Adding a new module

1. Create `src/modules/<domain>/`.
2. Add `<domain>.schema.ts` (Zod) and `<domain>.service.ts` (Prisma).
3. Add `<domain>.controller.ts` using `asyncHandler` + `sendData`.
4. Add `<domain>.routes.ts` and mount it in `app.ts`.
5. Add tests under `tests/`.
6. Update `docs/database.md` if the schema changed.

## Authentication flows

### Tenant signup

1. `POST /api/auth/signup` validates the input and stores a
   `signup_verifications` row with a bcrypt/argon2 password hash and an
   HMAC-SHA256 hash of a 6-digit code. Previous pending rows for that email are
   consumed.
2. The code is emailed. It expires after 10 minutes; five wrong attempts lock
   the row, and a resend is allowed after 60 seconds.
3. `POST /api/auth/signup/verify` compares the code, then in one transaction
   marks the row consumed, creates the tenant and the `owner` user with
   `email_verified_at` set. It returns an access token and sets the refresh
   cookie.

### Team invites

1. An owner or admin calls `POST /api/users/invites`. The API stores a
   `user_invites` row with a SHA-256 hash of a random 32-byte token and emails
   the link `${FRONTEND_URL}/accept-invite?token=...`.
2. `GET /api/auth/invites/:token` returns the invite preview (tenant name,
   email, role) so the frontend can render the set-password form.
3. `POST /api/auth/invites/accept` consumes the invite, creates the user with
   `email_verified_at` set, and signs them in. Invites expire after 72 hours.

### Sessions

- Access token: short-lived JWT (`ACCESS_TOKEN_MAX_AGE`) carrying
  `userId` and `tenantId`.
- Refresh token: random 32-byte value in an httpOnly cookie; only its hash is
  stored in `user_sessions`. Every refresh revokes the old row and creates a new
  one (rotation).
- Deactivating a user revokes all of their sessions immediately.

## Card rendering

- Layouts are validated with `cardLayoutV1Schema` from
  `@gaurav-ganguly/cardforge-card-renderer`, the same package the frontend uses
  for live previews.
- `GET /api/cards/:id/render.svg` renders from the issued card's snapshot, so
  preview and print are identical.
- Snapshot images (`/api/attachments/:id`) are inlined as data URLs before
  rendering. The frontend does the same through the renderer's
  `imageResolver`.
- PDFs rasterise the SVG at 300 DPI with `sharp` and place it with `pdfkit`.
  A single card becomes one card-sized page; batch printing uses A4 with a
  2 × 5 grid and crop marks.

## Testing

```bash
npm test          # run once
npm run test:watch
npm run typecheck
```

Tests use Vitest and Supertest. Endpoint tests that need a database will use a
separate test database (configured in Phase 1).

## Environment

All environment variables are declared and validated in `src/config/env.ts`.
Add new variables there first, then to `.env.example`.
