# Rules

- Avoid narrating obvious code with comments. Keep required lint/type-safety directives (`// SAFETY: ...`, `oxlint-disable`) and brief "why" comments only when an invariant isn't evident from the code.
- Define every server route with `createRouteConfig` and an explicit guard (`authorize(...)` or `isPublicAccess`).
- Run `bun run generate-client` after changing server OpenAPI routes or schemas.
- After changing `packages/db/reylo/schema.sql`, generate and apply migrations with `bun run db:migrate:new <name>` and `bun run db:migrate:dev`.
- Verify changes with `bun run db:lint`, `bun run check`, `bun run typecheck`, `bun run knip`, and `bun run test`.
