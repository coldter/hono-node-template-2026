# syntax=docker/dockerfile:1

# Pinned base images (exact versions + immutable multi-arch digests)
ARG BUN_IMAGE=oven/bun:1.4.5-alpine@sha256:da816670775f4c2b4e990b6b1847cf5540dcdc721a42033dd331ce7a88ba6a3b
ARG BUN_SLIM_IMAGE=oven/bun:1.4.5-slim@sha256:b780593f3e10918cbdaec3d5a08d52224b9198069a65eb47812085c2ec007643
ARG MYSQL_IMAGE=mysql:8.4.13@sha256:32e5836cf9530d670b55a27114f647c7d6bca27efacb87b47f83b41e7362c378
ARG NODE_IMAGE=node:26.15.0-alpine3.25@sha256:86e5f875d14818ce8131f24a3e8936c20694140045b8f03b645e60534852424e
ARG CADDY_IMAGE=caddy:2.11.9-alpine@sha256:003a97808e781aa9f7e75cc2f43d34d461099031faf5e20faefb9f61126836f0

FROM ${BUN_SLIM_IMAGE} AS bun-glibc

# =============================================================================
# Server production dependencies (runs in parallel with server-build)
# =============================================================================
FROM ${BUN_IMAGE} AS server-prod-deps
WORKDIR /app

COPY package.json bun.lock bunfig.toml ./
COPY apps/server/package.json ./apps/server/
COPY apps/web/package.json ./apps/web/
COPY packages/shared/package.json ./packages/shared/
COPY packages/email/package.json ./packages/email/
COPY packages/db/package.json ./packages/db/
COPY packages/authorization/package.json ./packages/authorization/

# 1. Install only server production deps (--ignore-scripts skips root postinstall).
# 2. Extract standalone Reylo CLI binary for the migrator target.
# 3. Prune Bun's isolated store to only packages reachable from apps/server/node_modules,
#    excluding @repo/* (bundled by tsdown), better-auth's optional vitest peer (test-only),
#    and @reylosql/engine-* (36MB; bundled server imports pure-JS reylo/module only).
RUN --mount=type=cache,target=/root/.bun/install/cache \
    bun install --production --frozen-lockfile --ignore-scripts --filter=server && \
    cp node_modules/.bun/@reylosql+engine-linux-*-musl*/node_modules/@reylosql/engine-linux-*-musl/bin/reylo /usr/local/bin/reylo && \
    chmod 0755 /usr/local/bin/reylo && \
    bun -e ' \
      const fs = require("node:fs"), path = require("node:path"); \
      const bunDir = "/app/node_modules/.bun"; \
      const keep = new Set(), queue = []; \
      const pkgJson = JSON.parse(fs.readFileSync("/app/apps/server/package.json", "utf8")); \
      const workspaceDeps = new Set( \
        Object.entries(pkgJson.dependencies ?? {}) \
          .filter(([, version]) => typeof version === "string" && version.startsWith("workspace:")) \
          .map(([name]) => name) \
      ); \
      const scan = (dir, skip, prefix = "") => { \
        let entries; \
        try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; } \
        for (const e of entries) { \
          const pkgName = prefix ? `${prefix}/${e.name}` : e.name; \
          if (e.name === ".bin" || skip.has(e.name) || skip.has(pkgName)) continue; \
          const full = path.join(dir, e.name); \
          if (e.isSymbolicLink()) { \
            const rel = path.relative(bunDir, path.resolve(dir, fs.readlinkSync(full))); \
            if (!rel.startsWith("..")) { \
              const pkg = rel.split(path.sep)[0]; \
              if (pkg && !keep.has(pkg)) { keep.add(pkg); queue.push(pkg); } \
            } \
          } else if (e.isDirectory() && e.name.startsWith("@")) { \
            scan(full, skip, e.name); \
          } \
        } \
      }; \
      scan("/app/apps/server/node_modules", workspaceDeps); \
      while (queue.length) { \
        const cur = queue.shift(); \
        const skip = new Set(["vitest"]); \
        if (cur.startsWith("reylo@")) skip.add("@reylosql"); \
        scan(path.join(bunDir, cur, "node_modules"), skip); \
      } \
      for (const entry of fs.readdirSync(bunDir)) { \
        if (!keep.has(entry)) fs.rmSync(path.join(bunDir, entry), { force: true, recursive: true }); \
      } \
      for (const dep of workspaceDeps) { \
        fs.rmSync(path.join("/app/apps/server/node_modules", dep), { force: true, recursive: true }); \
      } \
    '

# =============================================================================
# Server build stage (compiles TS, @repo/* workspaces & Reylo .sql via tsdown)
# =============================================================================
# Ephemeral MySQL 8.4 inside the build stage lets Reylo analyze .sql queries
# against packages/db/reylo/schema.sql with zero external DB or secrets.
FROM ${MYSQL_IMAGE} AS server-build
WORKDIR /app

COPY --from=bun-glibc /usr/local/bin/bun /usr/local/bin/bun
RUN ln -sf /usr/local/bin/bun /usr/local/bin/bunx

COPY package.json bun.lock bunfig.toml ./
COPY apps/server/package.json ./apps/server/
COPY apps/web/package.json ./apps/web/
COPY packages/shared/package.json ./packages/shared/
COPY packages/email/package.json ./packages/email/
COPY packages/db/package.json ./packages/db/
COPY packages/authorization/package.json ./packages/authorization/

RUN --mount=type=cache,target=/root/.bun/install/cache \
    bun install --frozen-lockfile --ignore-scripts --filter=server

COPY tsconfig.json tsconfig.base.json ./
COPY packages/authorization ./packages/authorization
COPY packages/db ./packages/db
COPY packages/email ./packages/email
COPY packages/shared ./packages/shared
COPY apps/server ./apps/server

RUN mkdir -p /tmp/mysqldata /tmp/mysqlrun && \
    chown mysql:mysql /tmp/mysqldata /tmp/mysqlrun && \
    mysqld --initialize-insecure --user=mysql --datadir=/tmp/mysqldata >/dev/null 2>&1 && \
    mysqld --user=mysql --datadir=/tmp/mysqldata \
      --socket=/tmp/mysqlrun/mysqld.sock \
      --pid-file=/tmp/mysqlrun/mysqld.pid \
      --bind-address=127.0.0.1 --port=3306 \
      --default-time-zone=+00:00 \
      --character-set-server=utf8mb4 --collation-server=utf8mb4_0900_ai_ci \
      --skip-log-bin --innodb-flush-log-at-trx-commit=0 \
      --innodb-doublewrite=0 --skip-name-resolve \
      >/tmp/mysql.log 2>&1 & \
    MYSQL_PID=$!; \
    for i in $(seq 1 80); do \
      mysqladmin --socket=/tmp/mysqlrun/mysqld.sock ping --silent >/dev/null 2>&1 && break; \
      sleep 0.25; \
    done; \
    ( \
      export DATABASE_URL="mysql://root@127.0.0.1:3306/app"; \
      mysql --socket=/tmp/mysqlrun/mysqld.sock -u root -e \
        "CREATE USER IF NOT EXISTS 'root'@'127.0.0.1'; GRANT ALL PRIVILEGES ON *.* TO 'root'@'127.0.0.1' WITH GRANT OPTION; CREATE DATABASE app CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;" && \
      mysql --socket=/tmp/mysqlrun/mysqld.sock -u root app < packages/db/reylo/schema.sql && \
      (cd apps/server && bun run build) \
    ); \
    status=$?; \
    if [ "$status" -ne 0 ] && [ -f /tmp/mysql.log ]; then \
      echo "--- Ephemeral MySQL log ---" >&2; \
      cat /tmp/mysql.log >&2; \
    fi; \
    mysqladmin --socket=/tmp/mysqlrun/mysqld.sock -u root shutdown >/dev/null 2>&1 || kill "$MYSQL_PID" 2>/dev/null || true; \
    wait "$MYSQL_PID" 2>/dev/null || true; \
    rm -rf /tmp/mysqldata /tmp/mysqlrun /tmp/mysql.log; \
    exit $status

# =============================================================================
# Migrator target (standalone Reylo CLI + locked migrations; shares NODE_IMAGE)
# =============================================================================
FROM ${NODE_IMAGE} AS migrator
WORKDIR /app/packages/db

LABEL org.opencontainers.image.title="app-db-migrate" \
      org.opencontainers.image.description="Database migration runner (Reylo Migrate)"

COPY --from=server-prod-deps /usr/local/bin/reylo /usr/local/bin/reylo
COPY packages/db/.reylo.yaml ./
COPY packages/db/reylo ./reylo

USER node

ENTRYPOINT ["reylo"]
CMD ["migrate", "deploy"]

# =============================================================================
# Server target (Node.js 26 production runtime; prebuilt ESM bundle only)
# =============================================================================
FROM ${NODE_IMAGE} AS server
WORKDIR /app

LABEL org.opencontainers.image.title="app-server" \
      org.opencontainers.image.description="Application API server"

ENV NODE_ENV=production

# Files stay root-owned and world-readable so the non-root runtime user cannot
# mutate application code or dependencies (and no chown -R copy-up layer).
COPY --from=server-prod-deps /app/node_modules/.bun ./node_modules/.bun
COPY --from=server-prod-deps /app/apps/server/node_modules ./apps/server/node_modules
COPY --from=server-build /app/apps/server/package.json ./apps/server/package.json
COPY --from=server-build /app/apps/server/dist ./apps/server/dist

WORKDIR /app/apps/server
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=10s --start-period=15s --retries=3 \
  CMD wget -q --spider http://127.0.0.1:3000/api/status || exit 1

USER node

CMD ["node", "dist/index.mjs"]

# =============================================================================
# Web build stage (isolated from server deps; precompresses SPA assets)
# =============================================================================
FROM ${BUN_IMAGE} AS web-build
WORKDIR /app

# GNU gzip (-9 -k) + zstd (-19) for build-time precompression; cached before
# source COPY so code edits skip apk.
RUN apk add --no-cache zstd gzip

COPY package.json bun.lock bunfig.toml ./
COPY apps/server/package.json ./apps/server/
COPY apps/web/package.json ./apps/web/
COPY packages/shared/package.json ./packages/shared/
COPY packages/email/package.json ./packages/email/
COPY packages/db/package.json ./packages/db/
COPY packages/authorization/package.json ./packages/authorization/

RUN --mount=type=cache,target=/root/.bun/install/cache \
    bun install --frozen-lockfile --ignore-scripts --filter=web

COPY tsconfig.json tsconfig.base.json ./
COPY packages/authorization ./packages/authorization
COPY packages/shared ./packages/shared
COPY apps/web ./apps/web

# Declared after source/dep layers so changing build args never busts install.
# Leaving optional brand ARGs without ENV avoids forcing "" over ?? defaults.
ARG VITE_SERVER_URL
ARG VITE_ENABLE_SIGNUP
ARG VITE_APP_NAME="App"
ARG VITE_COMPANY_NAME="Acme Inc."
ARG VITE_LOGO_TEXT="App"
ARG VITE_SUPPORT_EMAIL
ARG VITE_BRAND_PRIMARY_COLOR

WORKDIR /app/apps/web

RUN bun run build && \
    find dist -type f \( -name '*.js' -o -name '*.css' -o -name '*.html' -o -name '*.svg' \
      -o -name '*.json' -o -name '*.txt' -o -name '*.xml' -o -name '*.webmanifest' \) -print0 | \
    xargs -0 -r -P "$(nproc)" -I {} sh -c 'gzip -9 -k -f "$1" && zstd -19 -q -f "$1"' _ {}

# =============================================================================
# Caddy target (serves precompressed web SPA + reverse proxies API services)
# =============================================================================
FROM ${CADDY_IMAGE} AS caddy

LABEL org.opencontainers.image.title="app-web" \
      org.opencontainers.image.description="Application web frontend"

COPY deploy/Caddyfile /etc/caddy/Caddyfile
RUN API_DOMAIN=api.example.com APP_DOMAIN=app.example.com \
    caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null

COPY --from=web-build /app/apps/web/dist /srv/web

EXPOSE 80 443

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -q --spider http://127.0.0.1:2019/config/ || exit 1
