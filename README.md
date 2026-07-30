# Backend Platform

Production-ready, modular NestJS backend you can reuse across React Native apps, Unity games, iOS/Android clients, web apps, admin panels, and future AI products.

## Stack

| Layer | Technology |
|-------|------------|
| Runtime | Node.js + NestJS + TypeScript |
| Database | PostgreSQL + Prisma |
| Cache / Queues | Redis + BullMQ |
| Auth | JWT + Refresh Tokens + Argon2 + Google/Apple |
| Storage | AWS S3 / Cloudflare R2 |
| Push | FCM + APNs |
| Docs | Swagger/OpenAPI |
| Ops | Docker + Nginx + GitHub Actions |
| Quality | ESLint, Prettier, Husky, Commitlint, Jest |

## Architecture

Clean Architecture with feature modules:

- **Controllers** — HTTP boundary (DTOs, Swagger)
- **Services** — business logic
- **Repositories** — data access (Prisma)
- **Guards / Filters / Interceptors** — cross-cutting concerns
- **Queue processors** — async jobs (email, notifications, cleanup)

See [docs/architecture/OVERVIEW.md](docs/architecture/OVERVIEW.md).

## Folder structure

```
backend-platform/
├── src/
│   ├── modules/           # Feature modules (auth, users, uploads, …)
│   ├── common/            # Shared filters, guards, DTOs, decorators
│   ├── config/            # Env-based configuration + Zod validation
│   ├── database/prisma/   # PrismaService
│   ├── redis/             # Cache / OTP / sessions helpers
│   ├── mail/              # Nodemailer
│   ├── queue/             # BullMQ processors
│   ├── main.ts
│   └── app.module.ts
├── prisma/                # Schema, migrations, seed
├── docker/nginx/          # Reverse proxy
├── docs/                  # Architecture, API examples, deployment
├── test/                  # E2E tests
├── .github/workflows/     # CI pipeline
├── Dockerfile
└── docker-compose.yml
```

## Quick start

### Prerequisites

- Node.js 22+
- Docker Desktop (Postgres + Redis)
- npm 10+

### 1. Clone & install

```bash
git clone <your-repo-url> backend-platform
cd backend-platform
cp .env.example .env
npm install
```

### 2. Start infrastructure

```bash
docker compose up -d postgres redis
```

### 3. Migrate & seed

```bash
npx prisma migrate dev --name init
npm run prisma:seed
```

Default super admin (change immediately):

- Email: `admin@example.com`
- Password: `ChangeMeAdmin123!`

Override with `SEED_SUPER_ADMIN_EMAIL` / `SEED_SUPER_ADMIN_PASSWORD`.

### 4. Run API

```bash
npm run start:dev
```

- API: `http://localhost:3000/api/v1`
- Swagger: `http://localhost:3000/docs`
- Health: `http://localhost:3000/api/v1/health`

## Auth flow

1. `POST /api/v1/auth/register` — create account + email verification token
2. `POST /api/v1/auth/login` — access + refresh tokens, device session
3. `POST /api/v1/auth/refresh` — rotate refresh token (reuse detection)
4. `POST /api/v1/auth/logout` — revoke token / all devices
5. Social: `POST /api/v1/auth/google` | `/apple` with ID token
6. OTP: `POST /api/v1/auth/otp/request` → `/otp/verify`

All successful responses use:

```json
{
  "success": true,
  "message": "OK",
  "data": {},
  "errors": null,
  "timestamp": "2026-07-30T12:00:00.000Z"
}
```

## Modules

| Module | Capabilities |
|--------|----------------|
| Auth | Register, login, refresh, logout, password reset, email verify, Google/Apple, OTP, multi-device sessions |
| Users | Profile, preferences, privacy, soft delete, avatar URL |
| Uploads | Images/video/audio/PDF, MIME validation, S3/R2, signed URLs, chunk upload |
| Notifications | FCM, APNs, email, SMS, in-app + scheduling via BullMQ |
| Admin | Dashboard, user search, ban/suspend, roles, audit logs |
| Settings | Public + admin settings |
| Analytics | Basic admin aggregations |
| Health | Postgres + Redis checks |

## RBAC

Roles: `SUPER_ADMIN` → `ADMIN` → `MODERATOR` → `USER`

Permissions are `resource:action` (e.g. `users:ban`). Seeded in `prisma/seed.ts`.

## Docker (full stack)

```bash
docker compose up -d --build
```

Services: `api`, `postgres`, `redis`, `nginx` (port 80).

## CI/CD

GitHub Actions (`.github/workflows/ci.yml`): install → lint → test → build → docker build.

## Testing

```bash
npm test
npm run test:e2e
```

## Production

- Full guide: [docs/deployment/PRODUCTION.md](docs/deployment/PRODUCTION.md)
- **Free hosting** (Render + Neon + Upstash): [docs/deployment/FREE_HOSTING.md](docs/deployment/FREE_HOSTING.md)

Key practices:

- Rotate `JWT_*` secrets periodically; force refresh-token family revocation on compromise
- Keep Swagger disabled in production unless behind admin auth
- Use managed Postgres/Redis and object storage
- Put TLS at Nginx / load balancer
- Configure Sentry DSN for error monitoring

## Example requests

See [docs/api/EXAMPLES.md](docs/api/EXAMPLES.md).

## Extending for a new app

1. Keep shared modules (`auth`, `users`, `uploads`, `notifications`)
2. Add a feature module under `src/modules/<feature>`
3. Add Prisma models + migration
4. Register the module in `app.module.ts`
5. Document endpoints in Swagger

This platform is intentionally app-agnostic so HisabKitab, games, and future AI apps can share one backend with isolated feature modules.
