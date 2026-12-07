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
openssl rand -hex 32         # VAULT_MASTER_KEY
docker compose up -d db redis
bun install
bun run db:push
bun run dev:server           # terminal 1
bun run dev:web              # terminal 2
```

Optional demo data: bun run --filter server db:seed. Mailpit and other extras are in compose.extra.yaml.

## Commands

```bash
bun run build            # Build server and web
bun run check            # Lint and static checks
bun run fix              # Auto-fix lint/format
bun run typecheck        # Type-check all workspaces
bun run test             # Run tests (Vitest)
bun run test:coverage    # Tests with coverage
```

## Database

```bash
bun run db:generate
bun run db:migrate
bun run db:push
bun run db:studio
bun run --filter server db:seed
bun run --filter server seed:audit-logs
```

## Releases

Versioning uses Changesets. Add a changeset with bunx changeset; merging to main opens a "Version packages" PR, and merging that PR tags the release. See .changeset/README.md.

## Requirements

- Bun 1.4.5 (matches packageManager and CI)
- Node.js ^22.18.0 || ^24.0.0 || >=26.0.0
- PostgreSQL

## Structure

| Path                   | Purpose                                      |
| ---------------------- | -------------------------------------------- |
| apps/server            | Hono API with OpenAPI, Drizzle, and Postgres |
| apps/web               | React SPA (TanStack Router/Query, Zustand)   |
| packages/authorization | Policy/RBAC evaluation engine                |
| packages/db            | Drizzle schema, client, IDs, and migrations  |
| packages/shared        | Shared constants, types, and helpers         |
| packages/email         | React Email templates and transport          |

## Tech Stack

- Runtime: Bun
- API: Hono with OpenAPI
- Database: PostgreSQL + Drizzle ORM
- Auth: Better Auth
- Authorization: @repo/authorization (deny-by-default RBAC)
- Background jobs: Hatchet
- Rate limiting: Redis
- Email: React Email + Nodemailer
- Web: React, TanStack Router, TanStack Query, Zustand, Tailwind CSS
- Notifications: Firebase Cloud Messaging

### Vault

apps/server/src/lib/vault/ provides envelope encryption (AES-256-GCM) with a local master key. KMS providers are placeholders until configured; see apps/server/tests/vault/. Configure with VAULT_PROVIDER and VAULT_MASTER_KEY.

## Documentation

Package READMEs cover their APIs. Repository rules are in AGENTS.md.
