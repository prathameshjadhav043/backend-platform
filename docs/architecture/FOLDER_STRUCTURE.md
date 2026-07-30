# Folder structure

## `src/modules/`

Feature modules (vertical slices). Each module owns its controllers, services, DTOs, and optionally repositories.

| Folder | Purpose |
|--------|---------|
| `auth/` | Authentication, sessions, refresh tokens, social + OTP |
| `users/` | Profile, preferences, privacy, account deletion |
| `uploads/` | File validation, cloud storage, signed URLs, chunks |
| `notifications/` | Push, email, SMS, in-app + schedulers |
| `admin/` | Dashboard, user moderation, audit |
| `analytics/` | Aggregated metrics for admin |
| `settings/` | App-level key/value settings |
| `health/` | Liveness / readiness |

## `src/common/`

Shared cross-cutting code reused by all features.

| Folder | Purpose |
|--------|---------|
| `dto/` | Pagination + API response helpers |
| `decorators/` | `@Public`, `@Roles`, `@Permissions`, `@CurrentUser` |
| `filters/` | Global exception → standard API error shape |
| `guards/` | JWT, roles, permissions |
| `interceptors/` | Response wrapping + request logging |
| `pipes/` | Zod validation pipe |
| `constants/` | Roles, permissions, queue names |
| `utils/` | Crypto, pagination helpers |
| `interfaces/` | Shared TypeScript contracts |
| `middleware/` | Optional Express middleware hooks |

## `src/config/`

Environment-based configuration (`configuration.ts`) + Zod bootstrap validation.

## `src/database/`

Prisma client module. Keep raw SQL / complex queries out of controllers.

## `src/redis/`

Cache, OTP storage, rate-limit counters, session helpers.

## `src/mail/`

Transactional email via Nodemailer.

## `src/queue/`

BullMQ root registration + email/cleanup processors.

## `prisma/`

Schema, migrations, seed (roles, permissions, super admin, defaults).

## `docker/`

Nginx reverse proxy config for compose / production.

## `tests/` / `test/`

Unit (colocated `*.spec.ts`), integration, and Nest e2e suites.

## `docs/`

Architecture, deployment guide, API curl examples.

## `.github/workflows/`

CI: lint, test, build, docker image.
