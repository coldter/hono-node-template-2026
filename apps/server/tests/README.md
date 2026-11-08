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
├── setup.ts      # Shared mocks and database helpers
├── fixtures.ts   # Headers and test data
├── helpers.ts    # Response and assertion helpers
└── **/*.test.ts  # Feature tests
```

Use testClient from hono/testing with defaultHeaders:

```ts
const client = testClient(app);
const res = await client.api.endpoint.$get({}, { headers: defaultHeaders });
```
