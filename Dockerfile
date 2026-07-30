# =============================================================================
# Backend Platform — Multi-stage production image
# =============================================================================

# -----------------------------------------------------------------------------
# Build stage
# -----------------------------------------------------------------------------
FROM node:22-alpine AS build

WORKDIR /app

ENV HUSKY=0

RUN apk add --no-cache libc6-compat openssl

COPY package*.json ./
RUN npm ci

COPY prisma ./prisma
RUN npx prisma generate

COPY nest-cli.json tsconfig.json tsconfig.build.json ./
COPY src ./src

RUN npm run build

# -----------------------------------------------------------------------------
# Production stage
# -----------------------------------------------------------------------------
FROM node:22-alpine AS prod

WORKDIR /app

ENV NODE_ENV=production \
    HUSKY=0

RUN apk add --no-cache libc6-compat openssl dumb-init \
  && addgroup -S appgroup \
  && adduser -S appuser -G appgroup

COPY package*.json ./
# prisma CLI needed at runtime for migrate deploy on boot
RUN npm ci --omit=dev \
  && npm install prisma@6.19.3 --no-save \
  && npm cache clean --force

COPY prisma ./prisma
RUN npx prisma generate

COPY --from=build /app/dist ./dist
COPY scripts/start-prod.sh ./scripts/start-prod.sh
RUN chmod +x ./scripts/start-prod.sh \
  && chown -R appuser:appgroup /app

USER appuser

EXPOSE 3000

ENTRYPOINT ["dumb-init", "--"]
CMD ["./scripts/start-prod.sh"]
