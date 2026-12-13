# CardForge — Roles & Permissions

Roles are stored on `users.role` and are validated by Zod when a user is
created or updated.

| Role | Description |
|---|---|
| `owner` | Account owner (created on signup). Full access, including team management and tenant settings. |
| `admin` | Manages day-to-day operations and the team. Cannot demote or remove the owner. |
| `operator` | Creates and edits organizations, people, memberships, and issues cards. Cannot manage users or publish templates. |

## Permission matrix

| Action | owner | admin | operator |
|---|---|---|---|
| View tenant profile | yes | yes | yes |
| Update tenant profile | yes | yes | no |
| View team list | yes | yes | yes |
| Invite/update users | yes | yes | no |
| Change a user's role | yes | yes (not owner) | no |
| Deactivate a user | yes | yes (not owner) | no |
| Create/update organizations | yes | yes | yes |
| Deactivate/delete organizations | yes | yes | no |
| Manage contact persons | yes | yes | yes |
| Manage people | yes | yes | yes |
| Manage membership types | yes | yes | no |
| Manage memberships | yes | yes | yes |
| Manage custom field definitions | yes | yes | no |
| Create/edit templates | yes | yes | no |
| Publish a template version | yes | yes | no |
| Issue/revoke/replace cards | yes | yes | yes |
| Download print output | yes | yes | yes |
| View audit/activity (future) | yes | yes | no |

## Implementation notes

- Use `requireRole(...roles)` from `shared/security/rbac.ts` on top of
  `authenticate`.
- Ownership is per tenant. A user only ever acts on their own tenant.
- The owner account cannot be deactivated by another user.
- Hiding UI is not authorization; every route enforces its role.
