# `@repo/db`

PostgreSQL access for the monorepo powered by [Reylo](https://reylo.dev/docs) and `pg`. This package owns the declarative SQL schema, Reylo migrations, typed `.sql` queries, `pg.Pool` / transaction helpers, the Better Auth Postgres adapter, and prefixed ID generation.

## Ownership

- `reylo/schema.sql` is the declarative Postgres schema (tables, `CHECK` constraints, indexes, triggers).
- `reylo/migrations/` and `reylo/reylo.lock` hold committed migrations and chained checksums.
- `src/queries/<domain>/*.sql` holds single-statement SQL queries typed live against Postgres via TypeScript 7.1 content mappers.
- `src/client.ts` exports `createPgPool`, `withTransaction`, and `Executor` (`Pool | PoolClient`).
- `src/better-auth-adapter.ts` exports `createPgBetterAuthAdapter` (native `pg.Pool`, plural snake_case tables, native `text[]` support).
- `src/ids.ts` is the single source of truth for prefixed IDs (`ID_PREFIXES`, `generatePrefixedCuid`, `generateIdForModel`).

## Usage

```ts
import { createPgBetterAuthAdapter } from "@repo/db/auth-adapter";
import { createPgPool, withTransaction, type Executor } from "@repo/db/client";
import { generateIdForModel, ID_PREFIXES } from "@repo/db/ids";
import { getUserById } from "@repo/db/queries/users";
```

## Migrations & Query Linting

Configure `DATABASE_URL` (in `apps/server/.env`, `packages/db/.env.local`, or the shell environment), then run:

```sh
bun run db:migrate:new <name>   # Generate SQL migration from reylo/schema.sql
bun run db:migrate:dev          # Apply migrations locally and update reylo.lock
bun run db:migrate              # Apply locked migrations in CI/production
bun run db:lint                 # Check every SQL query for unindexed filters/joins
```
