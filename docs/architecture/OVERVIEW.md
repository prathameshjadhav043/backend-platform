# =============================================================================
# Architecture Overview — Backend Platform
# =============================================================================

This NestJS backend follows a **clean architecture** style: feature modules own
business use-cases, while shared infrastructure (database, Redis, mail, queues)
lives outside those features. Controllers stay thin; services orchestrate;
repositories isolate persistence.

## Goals

- Reuse one API across clients (React Native, Unity, Web, Admin).
- Keep domain logic independent of frameworks and transport details.
- Make features easy to add, test, and replace without cross-cutting churn.

## High-level layout

```
src/
├── main.ts                 # Bootstrap, global pipes/filters, Swagger
├── app.module.ts           # Root module wiring
├── config/                 # Env validation & typed configuration
├── common/                 # Shared guards, filters, DTOs, decorators, utils
├── database/               # Prisma client + shared repositories
├── redis/                  # Cache / session / OTP helpers
├── mail/                   # Transactional email
├── queue/                  # BullMQ processors & queue constants
└── modules/                # Feature modules (bounded contexts)
    ├── auth/
    ├── users/
    ├── uploads/
    ├── notifications/
    ├── settings/
    ├── admin/
    └── health/
```

## Layering (inside a feature)

Typical dependency direction is **inward**:

| Layer | Responsibility | Examples |
| --- | --- | --- |
| **Transport** | HTTP mapping, validation, auth guards | `*.controller.ts`, DTOs |
| **Application** | Use-cases / orchestration | `*.service.ts` |
| **Domain** | Rules, entities, errors (framework-light) | domain helpers, enums |
| **Infrastructure** | Prisma, S3, Twilio, Redis, Firebase | repositories, providers |

Rules of thumb:

1. Controllers call services — never Prisma or Redis directly.
2. Services depend on abstractions (repositories / providers), not raw SDKs when practical.
3. Repositories own queries and map Prisma models to domain/application shapes.
4. Shared cross-cutting concerns live in `common/` (filters, interceptors, pipes).

## Feature modules

Each folder under `src/modules/` is a Nest module that:

- Declares its own controllers, services, DTOs, and (when needed) strategies/guards.
- Exports only what other modules must consume.
- Keeps auth, uploads, notifications, etc. as **bounded contexts** rather than a monolith service.

Suggested internal structure per feature:

```
modules/<feature>/
├── <feature>.module.ts
├── <feature>.controller.ts
├── <feature>.service.ts
├── dto/
├── guards/          # feature-specific (optional)
├── strategies/      # e.g. passport strategies for auth
└── repositories/    # feature-owned persistence (optional)
```

## Cross-cutting infrastructure

| Concern | Location | Notes |
| --- | --- | --- |
| Config | `src/config` | Validated env (`DATABASE_URL`, JWT, storage, OAuth, …) |
| Database | `src/database` + `prisma/` | Schema & migrations are source of truth |
| Cache / queues | `src/redis`, `src/queue` | Redis + BullMQ workers |
| Mail / SMS / push | `mail`, Twilio, FCM/APNs providers | Side effects via queues when possible |
| Observability | Pino, Sentry, Terminus health | Health module for probes |

## Request flow

```
Client → Nginx → Nest controller → guards/pipes
       → feature service → repository / external provider
       → response DTO / interceptor → client
```

Background work (email, push, image processing) should be enqueued rather than
blocking the HTTP request when latency or reliability matters.

## Testing strategy

- **Unit**: services and pure helpers with mocked repositories.
- **Integration**: repositories against a test database when needed.
- **E2E**: HTTP flows for auth, profile, uploads (`test/` / `tests/`).

Keep feature tests co-located (`*.spec.ts`) so modules stay independently verifiable.

## Extending the platform

1. Add or extend the Prisma model + migration.
2. Create or update the feature module under `src/modules/`.
3. Wire the module in `AppModule`.
4. Document public endpoints (Swagger + `docs/api/EXAMPLES.md`).
5. Ensure CI (lint, test, build, Docker) stays green.

See also:

- [Production deployment](../deployment/PRODUCTION.md)
- [API examples](../api/EXAMPLES.md)
