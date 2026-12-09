# HONO Template

Production-ready monorepo template with authentication, RBAC, user management, audit logging, notifications, and background jobs.

## Quickstart

```bash
git clone <your-template-url> my-app
cd my-app
bun run template:init        # asks for app/brand details; use --dry-run to preview
cp apps/server/.env.example apps/server/.env
cp apps/web/.env.example apps/web/.env
openssl rand -hex 32         # BETTER_AUTH_SECRET
docker compose up -d db redis
bun install
bun run db:migrate:dev
bun run dev:server           # terminal 1
bun run dev:web              # terminal 2
```

Optional demo data: `bun run db:seed`. Mailpit and other extras are in `compose.extra.yaml`.

## Commands

```bash
bun run build            # Build server and web
bun run check            # Lint and static checks
bun run fix              # Auto-fix lint/format
bun run typecheck        # Type-check all workspaces (uses TS 7.1 + Reylo content mapper)
bun run knip             # Unused exports/dependencies check
bun run test             # Run tests (Vitest)
bun run test:coverage    # Tests with coverage
```

## Database (Reylo)

```bash
bun run db:migrate:new <name>  # Diff reylo/schema.sql -> new SQL migration
bun run db:migrate:dev         # Apply migrations locally and update reylo.lock
bun run db:migrate             # Deploy locked migrations (CI/production)
bun run db:migrate:status      # Verify schema, lockfile, and database match
bun run db:push                # Sync dev DB directly with schema.sql
bun run db:reset               # Rebuild dev DB from migrations
bun run db:lint                # EXPLAIN-check SQL queries for missing indexes
bun run db:play                # Local Reylo SQL playground
bun run db:seed                # Seed roles, admin user, and audit logs
bun run --filter server seed:audit-logs
```

## Releases

Versioning uses Changesets. Add a changeset with `bunx changeset`; merging to `main` opens a "Version packages" PR, and merging that PR tags the release. See `.changeset/README.md`.

## Requirements

- Node.js 26 (server runtime in development and production; Node 24+ minimum for Reylo)
- Bun 1.4.5 (package manager and workspace tooling)
- MySQL 8.4 (live database required for Reylo query type-checking and builds)

## Structure

| Path | Purpose |
| --- | --- |
| apps/server | Hono API on Node.js 26 with OpenAPI, Reylo, and MySQL |
| apps/web | React SPA (TanStack Router/Query, Zustand) |
| packages/authorization | Policy/RBAC evaluation engine |
| packages/db | Reylo schema, migrations, `.sql` queries, `mysql2` pool, & IDs |
| packages/shared | Shared constants, types, and helpers |
| packages/email | React Email templates and transport |

## Tech Stack

- Runtime: Node.js 26 (production & server scripts), Bun (package manager & monorepo tooling)
- API: Hono with OpenAPI
- Database: MySQL 8.4 + Reylo (`mysql2` driver)
- Auth: Better Auth (custom `mysql2` Pool adapter)
- Authorization: `@repo/authorization` (deny-by-default RBAC)
- Background jobs: BullMQ (Redis)
- Rate limiting: Redis
- Email: React Email + Nodemailer
- Web: React, TanStack Router, TanStack Query, Zustand, Tailwind CSS
- Notifications: Firebase Cloud Messaging

## Documentation

Package READMEs cover their APIs. Repository rules are in `AGENTS.md`.
