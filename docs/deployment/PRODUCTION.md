# Production Deployment Guide

This guide covers running **Backend Platform** in production with Docker Compose,
Nginx, Prisma migrations, secrets, and scaling notes.

## Prerequisites

- Docker Engine + Docker Compose v2
- A host with ports **80/443** (and optionally **22** for admin access)
- Filled production secrets (never commit `.env`)
- TLS certificates (Let's Encrypt or your CA)

## 1. Environment

1. Copy `.env.example` → `.env` on the server (outside git).
2. Set at least:

| Variable | Production guidance |
| --- | --- |
| `NODE_ENV` | `production` |
| `APP_URL` | Public HTTPS origin |
| `DATABASE_URL` | Strong password; private network hostname |
| `REDIS_*` / `REDIS_URL` | Private network; password if exposed |
| `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET` | ≥ 32 random chars; unique per env |
| `COOKIE_SECURE` | `true` |
| `CORS_ORIGINS` | Explicit allow-list of frontends |
| `SWAGGER_ENABLED` | `false` in public prod (or protect `/docs`) |
| Storage / OAuth / Twilio / Firebase / Sentry | Real credentials |

Compose overrides `DATABASE_URL` and Redis hostnames to the `postgres` / `redis`
service names when containers talk on the `backend` network. Keep local `.env`
values for host-side tooling; rely on Compose `environment:` for in-stack wiring.

## 2. Bring up the stack

From the repository root on the server:

```bash
docker compose pull   # if using published images
docker compose build  # when building the API from Dockerfile
docker compose up -d
```

Services:

| Service | Role | Ports |
| --- | --- | --- |
| `postgres` | Primary DB | `5432` (restrict in prod firewall) |
| `redis` | Cache / queues | `6379` (restrict) |
| `api` | NestJS app | internal `3000` |
| `nginx` | Reverse proxy | `80` (add `443` with TLS) |

Verify:

```bash
docker compose ps
curl -sS http://localhost/health
```

## 3. Database migrations

Run migrations **before** or as part of a rolling deploy, against the production DB:

```bash
# From a one-off container with the same image / env
docker compose run --rm api npx prisma migrate deploy

# Or exec into a running API container
docker compose exec api npx prisma migrate deploy
```

Notes:

- Prefer `migrate deploy` in production (not `migrate dev` / `db push`).
- Take a DB snapshot/backup before major schema changes.
- Keep migrations in `prisma/migrations` under version control.

## 4. Nginx & TLS

The bundled config (`docker/nginx/nginx.conf`) proxies `/api/` and `/docs` to
`api:3000`, enables gzip, security headers, `client_max_body_size 50m`, and a
simple rate-limit zone.

For HTTPS in production:

1. Obtain certificates (e.g. Certbot / ACME).
2. Mount certs into the Nginx container (or terminate TLS at a load balancer).
3. Listen on `443 ssl http2`, redirect `80` → `443`.
4. Add headers such as `Strict-Transport-Security`.
5. Prefer TLS termination at a cloud LB / CDN when available; keep Nginx as an
   internal reverse proxy if desired.

Example listen block sketch (adapt paths to your certs):

```nginx
listen 443 ssl http2;
ssl_certificate     /etc/nginx/certs/fullchain.pem;
ssl_certificate_key /etc/nginx/certs/privkey.pem;
```

Do **not** expose Postgres or Redis publicly; bind them to private networks or
firewall them to the app hosts only.

## 5. Secrets rotation

Rotate credentials on a schedule and after any suspected leak:

1. **JWT secrets** — generate new values, deploy, force re-login (refresh tokens
   signed with the old secret will fail).
2. **Database password** — update provider + `DATABASE_URL`, rolling restart API.
3. **Redis password** — update Redis config and app env together.
4. **OAuth / Twilio / S3 / Firebase** — rotate in the provider console, update env,
   restart API workers.
5. Prefer a secrets manager (AWS Secrets Manager, GCP Secret Manager, Vault,
   Doppler) over long-lived plain files when possible.

After rotation:

```bash
docker compose up -d --force-recreate api
```

## 6. Scaling

Vertical:

- Increase CPU/RAM for `api`, Postgres, and Redis as load grows.
- Tune Postgres (`shared_buffers`, connections) and Redis memory policy.

Horizontal:

- Run multiple `api` replicas behind Nginx / an external load balancer
  (`upstream` with several `api` hosts or a Docker Swarm / K8s Service).
- Keep **BullMQ workers** aware of concurrency; scale worker processes carefully
  so jobs are not duplicated unsafely.
- Use a managed Postgres / Redis for multi-node reliability.
- Store uploads on S3/R2 (already expected) — do not rely on local disk across replicas.
- Session/JWT: access tokens are stateless; refresh/OTP state in Redis/DB must be
  shared across instances.

Health checks (`/health`) should gate load-balancer traffic.

## 7. Observability & ops checklist

- [ ] Sentry DSN set; sample rates appropriate for prod
- [ ] Structured logs (Pino) shipped to your log stack
- [ ] Backups for Postgres (and Redis AOF/RDB if you store durable data there)
- [ ] Alerts on 5xx rate, latency, disk, and migration failures
- [ ] Swagger disabled or IP-restricted
- [ ] Rate limits (Nginx + Nest throttler) tuned for real traffic
- [ ] CI green on `main` before deploy (see `.github/workflows/ci.yml`)

## 8. Rollback

1. Redeploy the previous image tag / git SHA.
2. If a migration is incompatible, restore DB from backup **before** rolling app
   versions that expect the old schema — plan forward-only migrations when possible.

## Related docs

- [Architecture overview](../architecture/OVERVIEW.md)
- [API curl examples](../api/EXAMPLES.md)
