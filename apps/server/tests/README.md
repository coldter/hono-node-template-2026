# Server Tests

Vitest tests for the Hono API. The default suite runs without Postgres (SKIP_DB=true).

Database-backed tests need DATABASE_TEST_URL and a pushed schema:

```bash
DATABASE_URL=<test-db-url> bun run db:push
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
