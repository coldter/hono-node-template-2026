# HONO Template

Production-ready monorepo template with authentication, RBAC, user management, audit logging, notifications, and background jobs.

## Quickstart

```bash
git clone <your-template-url> my-app
cd my-app
bun run template:init        # asks for app/brand details; use --dry-run to preview
cp .env.example .env
openssl rand -hex 32         # paste into BETTER_AUTH_SECRET in .env
docker compose up -d
bun install
bun run db:migrate:dev
bun run dev:server           # terminal 1
bun run dev:web              # terminal 2
```

Optional extras:

- Seed demo admin user and audit logs: `bun run db:seed`
- Local SMTP inbox (Mailpit on `http://127.0.0.1:8025`): `docker compose --profile mail up -d` (and set `EMAIL_PROVIDER="nodemailer"` in `.env`)

## Commands

```bash
bun run build            # Build server and web
bun run check            # Lint and format checks (oxlint + oxfmt)
bun run fix              # Auto-fix lint/format
bun run typecheck        # Type-check all workspaces (TS 7.1 + Reylo)
bun run knip             # Unused exports/dependencies check
bun run test             # Run tests (Vitest)
bun run test:coverage    # Tests with coverage
bun run dev:storybook    # Component stories (Storybook)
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
bun run db:seed                # Seed admin user and sample audit logs
bun run --filter server seed:audit-logs
```

## Requirements

- Node.js 26 (server runtime in development and production; Node 24+ minimum for Reylo)
- Bun 1.4.5 (package manager and workspace tooling)
- MySQL 8.4 (live database required for Reylo query type-checking and builds)

## Structure

| Path | Purpose |
| --- | --- |
| apps/server | Hono API on Node.js 26 with OpenAPI, Reylo, and MySQL |
| apps/web | React SPA (TanStack Router, TanStack Query, Tailwind CSS) |
| packages/authorization | Deny-by-default RBAC / policy engine |
| packages/db | Reylo schema, migrations, `.sql` queries, `mysql2` pool, Better Auth adapter, & IDs |
| packages/shared | Shared constants, authorization policy, pagination, & brand helpers |
| packages/email | React Email templates and Nodemailer/Console transports |

## Tech Stack

- Runtime: Node.js 26 (production & server scripts), Bun (package manager & monorepo tooling)
- API: Hono with OpenAPI (`@hono/zod-openapi` + Scalar)
- Database: MySQL 8.4 + Reylo (`mysql2` driver)
- Auth: Better Auth (custom `mysql2` Pool adapter)
- Authorization: `@repo/authorization` (deny-by-default RBAC)
- Background jobs: BullMQ (Redis)
- Rate limiting: Redis (`hono-rate-limiter`)
- Email: React Email + Nodemailer
- Web: React, TanStack Router, TanStack Query, Tailwind CSS
- Notifications: Firebase Cloud Messaging

## Documentation

Package READMEs cover their APIs. Repository rules are in `AGENTS.md`.
