# Copy these into Render → Environment (never commit real secrets)

NODE_ENV=production
PORT=3000
APP_NAME=BackendPlatform
API_PREFIX=api/v1
APP_URL=https://YOUR-SERVICE.onrender.com
CORS_ORIGINS=*
COOKIE_SECURE=true
SWAGGER_ENABLED=true
SWAGGER_PATH=docs

# Neon
DATABASE_URL=postgresql://USER:PASS@ep-xxx-pooler.REGION.aws.neon.tech/neondb?sslmode=require
DIRECT_DATABASE_URL=postgresql://USER:PASS@ep-xxx.REGION.aws.neon.tech/neondb?sslmode=require

# Upstash
REDIS_URL=rediss://default:PASS@REGION.upstash.io:6379

# Auto-generate in Render or paste ≥32 char secrets
JWT_ACCESS_SECRET=
JWT_REFRESH_SECRET=
JWT_ACCESS_EXPIRES_IN=15m
JWT_REFRESH_EXPIRES_IN=30d
