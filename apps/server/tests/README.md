# Server Tests

Vitest tests for the Hono API server. The default suite needs no database: `vitest.config.ts` sets `SKIP_DB=true`, so `bun run test` works out of the box.

## Database-backed tests

Tests that opt in to Postgres need a test database and pushed schema:

```bash
DATABASE_URL=$DATABASE_TEST_URL bun run db:push
bun run test
```

## Structure

```
tests/
├── setup.ts      # Shared mocks and database helpers
├── fixtures.ts   # Static test data (headers, users)
├── helpers.ts    # Domain helpers (parse response, assert errors)
└── **/*.test.ts  # Test files organized by feature
```

## Writing Tests

```ts
import { testClient } from "hono/testing";
import { describe, expect, it } from "vitest";

import app from "@/server";

import { defaultHeaders } from "./fixtures";

const client = testClient(app);

describe("Feature Name", () => {
  it("should do something", async () => {
    const res = await client.api.endpoint.$get({}, { headers: defaultHeaders });

    expect(res.status).toBe(200);
  });
});
```

## Running Tests

```bash
bun run test                  # Run all tests
bun run test:watch            # Watch mode
bun run test:coverage         # Coverage report
bun run test -- -t "pattern"  # Run matching tests
```
