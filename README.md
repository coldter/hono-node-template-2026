# HONO Template

A production-ready monorepo template with authentication, RBAC, user management, audit logging, notifications, and background jobs.

## Quickstart

1. Clone the template:

   ```bash
   git clone <your-template-url> my-app
   cd my-app
   ```

2. Personalize the template (renames `@repo/*` workspaces, sets brand defaults, then self-deletes):

   ```bash
   bun run template:init
   ```

   The script asks for an app name, package scope, company name, and support email. Use `--dry-run` first if you want to preview.

3. Configure environment:

   ```bash
   cp apps/server/.env.example apps/server/.env
   cp apps/web/.env.example apps/web/.env
   # Generate secrets:
   openssl rand -hex 32   # BETTER_AUTH_SECRET
   openssl rand -hex 32   # VAULT_MASTER_KEY
   ```

4. Start infrastructure (Postgres, Redis, optional Mailpit):

   ```bash
   docker compose up -d db redis
   # see compose.extra.yaml for additional services
   ```

5. Install and push schema:

   ```bash
   bun install
   bun run db:push
   # Optional demo data (roles, users, audit logs):
   bun run --filter server db:seed
   ```

6. Run dev (use split terminals for the API and the web app):

   ```bash
   bun run dev:server   # terminal 1
   bun run dev:web      # terminal 2
   ```

## Build

```bash
bun install                          # Install dependencies
bun run build                        # Build the server and web apps
bun run check                        # Lint + static checks
bun run fix                          # Auto-fix lint/format issues
bun run typecheck                    # Type-check all workspaces
bun run test                         # Run tests (Vitest)
bun run test:coverage                # Run tests with coverage
```

## Database

```bash
bun run db:generate                      # Generate migration files
bun run db:migrate                       # Apply migrations
bun run db:push                          # Push schema (local dev)
bun run db:studio                        # Open Drizzle Studio
bun run --filter server db:seed          # Seed roles, users, and audit logs
bun run --filter server seed:audit-logs  # Seed audit logs only
```

## Releases

Versioning uses [Changesets](https://github.com/changesets/changesets). Add a changeset to any user-facing PR with `bunx changeset`. On merge to `main`, CI opens a "Version packages" PR that updates changelogs; merging that PR tags the release.

## Requirements

- Bun 1.4.4 (matches `packageManager` in root `package.json` and CI)
- Node.js `^22.18.0 || ^24.0.0 || >=26.0.0` (matches `engines` in root `package.json`)
- PostgreSQL

## Structure

| Path                     | Purpose                                       |
| ------------------------ | --------------------------------------------- |
| `apps/server`            | Main Hono API with OpenAPI + Drizzle/Postgres |
| `apps/web`               | React SPA (TanStack Router/Query, Zustand)    |
| `packages/authorization` | Policy/RBAC evaluation engine                 |
| `packages/db`            | Drizzle schema, client, IDs, and migrations   |
| `packages/shared`        | Shared runtime constants, types, and helpers  |
| `packages/email`         | React Email templates + transport utilities   |

## Tech Stack

- **Runtime**: Bun
- **API**: Hono with OpenAPI
- **Database**: PostgreSQL + Drizzle ORM
- **Auth**: Better-Auth
- **Authorization**: `@repo/authorization` (deny-by-default RBAC)
- **Background Jobs**: Hatchet
- **Rate limiting**: Redis
- **Email**: React Email + Nodemailer
- **Web**: React, TanStack Router, TanStack Query, Zustand, Tailwind CSS
- **Notifications**: Firebase Cloud Messaging

### Secrets vault (available primitive)

`apps/server/src/lib/vault/` ships an envelope-encryption vault (AES-256-GCM via a local master key; AWS/GCP/Azure KMS providers are placeholders that throw until configured). It has no default consumer - wire it wherever you store third-party credentials or other secrets at rest. See `apps/server/tests/vault/` for usage examples. Configure via `VAULT_PROVIDER` / `VAULT_MASTER_KEY`.

## Documentation

See the package READMEs (`packages/authorization`, `packages/db`, `packages/email`, `packages/shared`) for architecture details and [AGENTS.md](AGENTS.md) for repository rules.
