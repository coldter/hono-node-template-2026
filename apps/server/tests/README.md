# Server Tests

Vitest tests for the Hono API. Unit tests run with `SKIP_DB=true` (while Reylo's Vite plugin still compiles `.sql` imports against `DATABASE_URL` or `packages/db/reylo/.cache`).

Database-backed tests in `@repo/db` run when `DATABASE_TEST_URL` or `DATABASE_URL` points to a migrated database:

```bash
DATABASE_URL=<test-db-url> bun run db:migrate
bun run test
```

## Commands

```bash
bun run test
bun run test:watch
bun run test:coverage
cd apps/server && bun run test -- -t "pattern"
```

## Structure

```text
tests/
└── **/*.test.ts  # Feature and unit tests
```
