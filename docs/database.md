# CardForge — Database

PostgreSQL, managed with Prisma. Every tenant-owned table has `tenant_id` and
every query filters by it. Reference tables are global.

## Tables

### Tenancy and identity

| Table | Purpose |
|---|---|
| `tenants` | One row per customer account. `status` is `active` or `inactive`. |
| `users` | Login accounts. Email is globally unique. `role` is `owner`, `admin` or `operator`. `email_verified_at` records verification. |
| `user_sessions` | Refresh-token rotation. Only the token hash is stored; `revoked_at` ends a session. |
| `signup_verifications` | Pending tenant signups. Stores the hashed 6-digit code, attempt count and expiry. A new signup for the same email replaces the old row. |
| `user_invites` | One-time invite links. Only the token hash is stored. A partial unique index allows one pending invite per tenant+email. |

### Organizations

| Table | Purpose |
|---|---|
| `organization_types` | Global reference list (school, college, …). |
| `organizations` | Tenant-owned organizations. Optional logo attachment. |
| `organization_contact_persons` | Contacts belonging to one organization. |

### People and memberships

| Table | Purpose |
|---|---|
| `people` | People records, optionally linked to an organization. |
| `membership_types` | Tenant-defined membership categories. |
| `organization_memberships` | Links a person to an organization with a membership type, external id and dates. |
| `custom_field_definitions` | Tenant-defined fields for people or memberships. |
| `custom_field_values` | Values for those definitions. |

### Cards

| Table | Purpose |
|---|---|
| `card_templates` | One row per design, optionally scoped to an organization and membership type. |
| `card_template_versions` | Immutable published layouts; drafts can be edited. `layout_schema_version` matches the renderer package. |
| `issued_cards` | Cards issued for a membership. `tenant_id` scopes every query, and `card_number` is unique per tenant. |

### Card snapshots

`issued_cards.snapshot_data` stores everything the card displays at issue time:
person, organization, membership, membership type, custom data, card number and
template version. Rendering never reads live records, so reprinting an old card
always produces the same output. `snapshot_version` allows changing the snapshot
format later while still rendering old cards.

### Shared

| Table | Purpose |
|---|---|
| `attachments` | Uploaded files. Metadata lives in the database; bytes live in the storage driver. |
| `countries`, `states` | Global address reference data. |

## Migrations

```bash
npx prisma migrate dev --name describe_the_change   # create + apply
npx prisma migrate deploy                           # apply in production
```

Always review the generated SQL. Data backfills (for example the
`email_verified_at` backfill for existing users) are added to the migration by
hand.

## Conventions

- Timestamps are `timestamptz(6)`.
- Primary keys are auto-incrementing integers.
- Snake_case column names via `@map`; camelCase fields in Prisma and TypeScript.
- Money-like or size values that may exceed JavaScript's safe integer use
  `BigInt` (for example `attachments.size_bytes`).
