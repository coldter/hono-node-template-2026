# `@repo/authorization`

Type-safe, fail-closed authorization built around a flat map of plain synchronous policy functions (`"resource:action"`).

## Core API (`@repo/authorization`)

```ts
import { createAuthorizer } from "@repo/authorization";

interface Actor {
  readonly id: string;
  readonly isActive: boolean;
  readonly roles: readonly ("admin" | "user")[];
}

export const authorization = createAuthorizer({
  isActive: (actor: Actor) => actor.isActive,
  policies: {
    "user:list": (actor: Actor) => actor.roles.includes("admin"),
    "user:deactivate": (actor: Actor, target: { id: string }) =>
      actor.roles.includes("admin") && target.id !== actor.id,
  },
});

// Check a single permission
authorization.can(actor, "user:list");
authorization.can(actor, "user:deactivate", { id: "usr_2" });

// Bind once per request or UI component
const authz = authorization.forActor(actor);
authz.can("user:list");
```

- **Deny-by-default**: unknown permissions, `null`/`undefined` actors, inactive actors, and missing targets return `{ allowed: false }`.
- **Fail-closed**: exceptions thrown by `isActive`, `precheck`, or policy functions produce `{ allowed: false, reason: "EVALUATION_ERROR", cause }`.

## Hono Middleware (`@repo/authorization/hono`)

```ts
import { createAuthorize, getAuthorizedTarget } from "@repo/authorization/hono";

export const authorize = createAuthorize(authorization, {
  resolveActor: (c) => c.get("actor"),
  onError: (event) => logger.error("Authorization error", event),
});

// Untargeted route
app.get("/users", authorize("user:list"), listUsers);

// Targeted route with loader (and optional precheck before hitting the DB)
app.post(
  "/users/:userId/deactivate",
  authorize("user:deactivate", (c) => ({ id: c.req.param("userId") })),
  deactivateUser
);
```

- Runs authentication (`401`), `isActive` (`403`), and optional `precheck` (`403`) before invoking `load(c)`.
- Maps `null`/`undefined` from `load(c)` to `404` and exposes the loaded target via `getAuthorizedTarget(c)`.
