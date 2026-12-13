# CardForge – Backend

**Design once. Generate thousands. Print with ease.**

CardForge is a multi-tenant ID-card management platform that helps vendors manage multiple organizations, maintain personnel records, design reusable ID-card templates, and streamline ID-card generation.

The platform aims to simplify ID-card management through a centralized system with secure tenant isolation and scalable backend architecture.

## Tech Stack

- **Runtime:** Node.js
- **Framework:** Express.js
- **Language:** TypeScript
- **Database:** PostgreSQL
- **ORM:** Prisma
- **Authentication:** JWT
- **Validation:** Zod
- **Password Hashing:** Argon2
- **Card rendering:** `@gaurav-ganguly/cardforge-card-renderer` (SVG), `sharp` + `pdfkit` (PDF)

## Getting Started

Follow these steps to run the project locally.

### Prerequisites

- Node.js
- npm
- PostgreSQL
- Git

### 1. Clone the Repository

```bash
git clone <repository-url>
cd cardforge-backend
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Configure Environment Variables

Create a `.env` file in the project root.

```env
DATABASE_URL="postgresql://postgres:password@localhost:5432/cardforge?schema=public"
PORT=8080
NODE_ENV=development
FRONTEND_URL=http://localhost:5173
PUBLIC_BASE_URL=http://localhost:3000

SECRET_KEY=
ACCESS_TOKEN_MAX_AGE=15m
REFRESH_TOKEN_MAX_AGE_SECONDS=2592000

# Email delivery (console in development, smtp in production)
MAIL_TRANSPORT=console
MAIL_FROM="CardForge <no-reply@cardforge.local>"
SMTP_HOST=
SMTP_PORT=587
SMTP_USER=
SMTP_PASS=
```

Add the authentication secrets required by the application. Refer to the configuration files for the exact variable names.

In development, `MAIL_TRANSPORT=console` prints verification emails (OTP codes
and invite links) to the terminal. In production, set `MAIL_TRANSPORT=smtp` and
provide the SMTP settings.

### 4. Create the Database

Create a PostgreSQL database named `cardforge` using pgAdmin or the PostgreSQL command line.

### 5. Generate Prisma Client

```bash
npx prisma generate
```

### 6. Run Database Migrations

```bash
npx prisma migrate deploy
```

### 7. Seed Reference Data

Run the following commands to populate the initial reference data:

```bash
npx tsx prisma/seed-organization-types.ts
npx tsx prisma/seed-locations.ts
```

Both seeders are safe to run more than once. `npm run db:seed` runs both in
order.

### 8. Start the Development Server

```bash
npm run dev
```

The backend server should now be running locally.

## Useful Commands

| Command | Description |
|---|---|
| `npm run dev` | Start development server |
| `npm run build` | Generate Prisma client and build the application |
| `npm start` | Start production server |
| `npm run typecheck` | Run TypeScript type checking |
| `npm test` | Run the test suite |
| `npm run db:seed` | Seed organization types and locations |
| `npx prisma studio` | Open Prisma Studio |
| `npx prisma generate` | Generate Prisma Client |

## API overview

API responses are sent with `Cache-Control: no-store` and ETags disabled, so
clients always receive a response body instead of a bodyless `304`.

| Method | Path | Description |
|---|---|---|
| `GET` | `/health` | Service status |
| `GET` | `/health/db` | Database connectivity |
| `POST` | `/api/auth/signup` | Start a tenant signup; emails a 6-digit code |
| `POST` | `/api/auth/signup/verify` | Verify the code and create the tenant + owner |
| `POST` | `/api/auth/signup/resend` | Send a new signup code |
| `POST` | `/api/auth/login` | Email + password login |
| `POST` | `/api/auth/refresh` | Rotate the refresh cookie |
| `POST` | `/api/auth/logout` | Revoke the refresh token |
| `GET` | `/api/auth/invites/:token` | Public invite preview (tenant, role, email) |
| `POST` | `/api/auth/invites/accept` | Accept an invite and set a password |
| `GET` | `/api/users` | List tenant users |
| `GET` | `/api/users/invites` | List pending invites |
| `POST` | `/api/users/invites` | Invite a teammate (owner/admin) |
| `POST` | `/api/users/invites/:id/resend` | Resend an invite |
| `DELETE` | `/api/users/invites/:id` | Revoke an invite |
| `PATCH` | `/api/users/:id/role` | Change a teammate's role |
| `PATCH` | `/api/users/:id/status` | Activate/deactivate a teammate |
| `GET` | `/api/tenant` | Current tenant profile |
| `GET` | `/api/organizations` | List organizations (search, filter, pagination) |
| `GET` | `/api/organizations/:id` | Organization detail with contacts |
| `POST` | `/api/organizations` | Create an organization (multipart `logo` optional) |
| `PATCH` | `/api/organizations/:id` | Update an organization |
| `DELETE` | `/api/organizations/:id` | Delete an organization without memberships |
| `POST` | `/api/organizations/:id/contacts` | Add a contact person |
| `PATCH` | `/api/organizations/:id/contacts/:contactId` | Update a contact person |
| `DELETE` | `/api/organizations/:id/contacts/:contactId` | Delete a contact person |
| `GET` | `/api/organizations/:id/fields` | Custom field definitions for a membership type |
| `POST` | `/api/organizations/:id/fields` | Create a custom field (owner/admin) |
| `PATCH` | `/api/organizations/:id/fields/:fieldId` | Update a custom field |
| `DELETE` | `/api/organizations/:id/fields/:fieldId` | Delete a custom field |
| `GET` | `/api/people` | List people (search, filter, pagination) |
| `GET` | `/api/people/:id` | Person detail with memberships |
| `POST` | `/api/people` | Create a person (multipart `photo` optional) |
| `PATCH` | `/api/people/:id` | Update a person |
| `DELETE` | `/api/people/:id` | Delete a person without memberships |
| `GET` | `/api/membership-types` | List membership types |
| `POST` | `/api/membership-types` | Create a membership type (owner/admin) |
| `PATCH` | `/api/membership-types/:id` | Update a membership type |
| `DELETE` | `/api/membership-types/:id` | Delete an unused membership type |
| `GET` | `/api/memberships` | List memberships (filters, search, pagination) |
| `GET` | `/api/memberships/:id` | Membership detail with custom data |
| `POST` | `/api/memberships` | Create a membership |
| `PATCH` | `/api/memberships/:id` | Update a membership |
| `DELETE` | `/api/memberships/:id` | Delete a membership without cards |
| `GET` | `/api/templates` | List card templates |
| `GET` | `/api/templates/:id` | Template with all versions |
| `POST` | `/api/templates` | Create a template (owner/admin) |
| `PATCH` | `/api/templates/:id` | Update a template |
| `DELETE` | `/api/templates/:id` | Delete a template without cards |
| `GET` | `/api/templates/:id/preview.svg?side=front&versionId=1` | Preview rendered from sample data (newest published version by default) |
| `GET` | `/api/templates/:id/versions/:versionId` | Full layout of a version |
| `POST` | `/api/templates/:id/versions` | Create a draft version |
| `PATCH` | `/api/templates/:id/versions/:versionId` | Update a draft version |
| `POST` | `/api/templates/:id/versions/:versionId/publish` | Publish a version |
| `DELETE` | `/api/templates/:id/versions/:versionId` | Delete a draft version |
| `GET` | `/api/cards` | List issued cards |
| `GET` | `/api/cards/:id` | Card detail with its snapshot |
| `POST` | `/api/cards` | Issue a card from a published version |
| `POST` | `/api/cards/:id/revoke` | Revoke a card |
| `POST` | `/api/cards/:id/replace` | Replace a card |
| `GET` | `/api/cards/:id/render.svg?side=front` | Rendered SVG preview |
| `GET` | `/api/cards/:id/render.pdf?side=front` | Single-card PDF |
| `POST` | `/api/cards/print` | A4 print sheet PDF (up to 200 cards) |
| `GET` | `/api/reference/organization-types` | Organization types |
| `GET` | `/api/reference/countries` | Countries |
| `GET` | `/api/reference/states?countryId=` | States |
| `GET` | `/api/attachments/:id` | Download a tenant file (auth required) |

Protected routes expect `Authorization: Bearer <accessToken>`. The refresh
token lives in an httpOnly cookie scoped to `/api/auth`.

## Documentation

- [Architecture and conventions](docs/architecture.md)
- [Roles and permissions](docs/rbac.md)
- [Database tables](docs/database.md)

---

**CardForge – Simplifying ID-card management, one organization at a time.**
