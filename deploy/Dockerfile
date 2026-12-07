# syntax=docker/dockerfile:1
# =============================================================================
# Shared dependency stage (Bun installs lockfile; musl matches Alpine runtime)
# =============================================================================
FROM oven/bun:1.4.5-alpine AS deps
WORKDIR /app

COPY package.json bun.lock turbo.json ./
COPY apps/server/package.json ./apps/server/
COPY apps/web/package.json ./apps/web/
COPY packages/shared/package.json ./packages/shared/
COPY packages/email/package.json ./packages/email/
COPY packages/db/package.json ./packages/db/
COPY packages/authorization/package.json ./packages/authorization/

RUN --mount=type=cache,target=/root/.bun/install/cache bun install --frozen-lockfile

# =============================================================================
# Server target (Node.js 26 production runtime)
# =============================================================================
FROM node:26-alpine AS server
WORKDIR /app

LABEL org.opencontainers.image.title="app-server" \
      org.opencontainers.image.description="Application API server"

ENV NODE_ENV=production

COPY --from=deps /app/package.json ./
COPY apps/server ./apps/server
COPY packages/shared ./packages/shared
COPY packages/email ./packages/email
COPY packages/db ./packages/db
COPY packages/authorization ./packages/authorization

RUN rm -rf \
      ./apps/server/node_modules \
      ./packages/shared/node_modules \
      ./packages/email/node_modules \
      ./packages/db/node_modules \
      ./packages/db/reylo/.cache \
      ./packages/authorization/node_modules

COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/apps/server/node_modules ./apps/server/node_modules
COPY --from=deps /app/packages/shared/node_modules ./packages/shared/node_modules
COPY --from=deps /app/packages/email/node_modules ./packages/email/node_modules
COPY --from=deps /app/packages/db/node_modules ./packages/db/node_modules
COPY --from=deps /app/packages/authorization/node_modules ./packages/authorization/node_modules

RUN chown -R node:node /app

WORKDIR /app/apps/server
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=10s --start-period=15s --retries=3 \
  CMD wget -qO- http://localhost:3000/api/status || exit 1

USER node

CMD ["./node_modules/.bin/tsx", "--import", "reylo/register", "src/index.ts"]

# =============================================================================
# Web build stage (intermediate -- not a final target)
# =============================================================================
FROM oven/bun:1.4.5-alpine AS web-build
WORKDIR /app

ARG VITE_SERVER_URL
ARG VITE_ENABLE_SIGNUP
ARG VITE_APP_NAME="App"
ARG VITE_COMPANY_NAME="Acme Inc."
ARG VITE_SUPPORT_EMAIL="support@example.com"
ARG VITE_APP_URL="http://localhost:3001"
ARG VITE_LOGO_TEXT="App"
ARG VITE_BRAND_PRIMARY_COLOR="#2563eb"

COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/package.json ./
COPY tsconfig.json tsconfig.base.json ./

COPY apps/web ./apps/web
COPY packages/shared ./packages/shared
RUN rm -rf ./apps/web/node_modules ./packages/shared/node_modules

# openapi-ts reads the cached OpenAPI spec from apps/server
COPY apps/server/openapi.cache.json ./apps/server/openapi.cache.json

WORKDIR /app/apps/web

ENV VITE_SERVER_URL="$VITE_SERVER_URL"
ENV VITE_ENABLE_SIGNUP="$VITE_ENABLE_SIGNUP"
ENV VITE_APP_NAME="$VITE_APP_NAME"
ENV VITE_COMPANY_NAME="$VITE_COMPANY_NAME"
ENV VITE_SUPPORT_EMAIL="$VITE_SUPPORT_EMAIL"
ENV VITE_APP_URL="$VITE_APP_URL"
ENV VITE_LOGO_TEXT="$VITE_LOGO_TEXT"
ENV VITE_BRAND_PRIMARY_COLOR="$VITE_BRAND_PRIMARY_COLOR"
RUN --mount=type=cache,target=/root/.bun/install/cache bun install --frozen-lockfile && bun run generate-client && bun run build

# Max-level build-time compression: Caddy's file_server serves these .gz/.zst
# sidecars directly (precompressed), so the SPA costs zero compression CPU at
# runtime and gets better ratios than per-request encode. GNU gzip is installed
# because busybox gzip does not reliably support -9/-k; both tools keep the
# originals for clients without Accept-Encoding. This stage is intermediate, so
# the packages never ship. Binary formats (images, woff2) are already
# compressed and are deliberately excluded.
RUN apk add --no-cache zstd gzip && \
    find dist -type f \( -name '*.js' -o -name '*.css' -o -name '*.html' -o -name '*.svg' \
        -o -name '*.json' -o -name '*.txt' -o -name '*.xml' -o -name '*.webmanifest' \) \
        -exec gzip -9 -k -f {} \; -exec zstd -19 -q -f {} \;

# =============================================================================
# Caddy target (serves web SPA + reverse proxies API services)
# =============================================================================
FROM caddy:2-alpine AS caddy

LABEL org.opencontainers.image.title="app-web" \
      org.opencontainers.image.description="Application web frontend"

COPY deploy/Caddyfile /etc/caddy/Caddyfile
COPY --from=web-build /app/apps/web/dist /srv/web

EXPOSE 80 443
