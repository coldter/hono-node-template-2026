# `@repo/db`

MySQL 8.4 access for the monorepo powered by [Reylo](https://reylo.dev/docs) and `mysql2`. This package owns the declarative SQL schema, Reylo migrations, typed `.sql` queries, `mysql2` pool / transaction helpers, the Better Auth MySQL adapter, and prefixed ID generation.

## Ownership

- `reylo/schema.sql` is the declarative MySQL schema (tables, `CHECK` / JSON Schema constraints, indexes, triggers).
- `reylo/migrations/` and `reylo/reylo.lock` hold committed migrations and chained checksums.
- `src/queries/<domain>/*.sql` holds single-statement SQL queries typed live against MySQL via TypeScript 7.1 content mappers.
- `src/client.ts` exports `createMysqlPool`, `withTransaction`, `getAffectedRows`, UTC datetime helpers, and `Executor` (`Pool | PoolConnection`).
- `src/better-auth-adapter.ts` exports `createMysqlBetterAuthAdapter` (native `mysql2` Pool, plural snake_case tables, JSON array support).
- `src/ids.ts` is the single source of truth for prefixed IDs (`ID_PREFIXES`, `generatePrefixedCuid`, `generateIdForModel`).

## Usage

```ts
import { createMysqlBetterAuthAdapter } from "@repo/db/auth-adapter";
import {
  createMysqlPool,
  withTransaction,
  type Executor,
} from "@repo/db/client";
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
