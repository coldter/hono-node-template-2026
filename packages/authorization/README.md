# @repo/authorization

Tiny, synchronous authorization engine for TypeScript with a typed Hono adapter. Policies are plain functions keyed by `"resource:action"` and run identically on server and client.

## Quick start

```ts
import { createAuthorizer } from "@repo/authorization";

interface AppActor {
  readonly id: string;
  readonly roles: readonly ("admin" | "user")[];
  readonly status: "active" | "inactive" | "deleted" | "locked";
}

interface UserTarget {
  readonly id: string;
}

const isAdmin = (actor: AppActor) => actor.roles.includes("admin");
const isSelf = (actor: AppActor, target: UserTarget) => target.id === actor.id;

export const authorization = createAuthorizer({
  isActive: (actor: AppActor) => actor.status === "active",
  policies: {
    "audit-log:list": isAdmin,
    "notification:read": () => true,
    "user:deactivate": (actor: AppActor, target: UserTarget) =>
      isAdmin(actor) && !isSelf(actor, target),
    "user:list": isAdmin,
    "user:view": (actor: AppActor, target: UserTarget) =>
      isAdmin(actor) || isSelf(actor, target),
  },
});
```

## Core API

- `createAuthorizer({ isActive?, policies })` compiles policies into an O(1) map.
  - 0- or 1-parameter policy functions are untargeted (`can(actor, "user:list")`).
  - 2-parameter policy functions are target-scoped (`can(actor, "user:view", target)`). TypeScript requires `target` on every check and a loader on Hono `authorize(...)`.
- `can(actor, permission, target?)` — synchronous boolean check.
- `evaluate(actor, permission, target?)` — returns `{ allowed: true }` or `{ allowed: false, reason, cause? }`.
- `assertCan(actor, permission, target?)` — throws `AuthorizationError` when denied.
- `forActor(actor)` — binds an actor once (caching `isActive`) and returns `{ can, evaluate, assertCan }`.

### Evaluation order (fail-closed)

1. Missing actor → `UNAUTHENTICATED` (`401`)
2. `isActive(actor)` returns `false` → `INACTIVE` (`403`)
3. Unknown permission or missing required target → `FORBIDDEN` (`403`)
4. Policy returns `false` → `FORBIDDEN` (`403`)
5. Thrown predicate → `EVALUATION_ERROR` (`500`)

## Hono adapter (`@repo/authorization/hono`)

```ts
import { createAuthorize, getAuthorizedTarget } from "@repo/authorization/hono";

const authorize = createAuthorize(authorization, {
  resolveActor: (c) => c.get("actor"),
});

// Untargeted route
app.get("/users", authorize("user:list"), listUsers);

// Targeted route — pass a loader directly (sync or async)
app.post(
  "/users/:userId/deactivate",
  authorize("user:deactivate", (c) => ({ id: c.req.param("userId") })),
  deactivateUser
);

// Expensive DB loader — short-circuit ineligible roles before hitting Postgres
app.patch(
  "/orders/:orderId/refund",
  authorize("order:refund", {
    precheck: (actor) => actor.roles.includes("admin"),
    load: (c) => loadOrderById(c.req.param("orderId")),
  }),
  (c) => {
    const order = getAuthorizedTarget<OrderTarget>(c);

    return c.json({ id: order.id });
  }
);
```

- Always runs authentication (`401`), `isActive` (`403`), and optional `precheck` (`403`) **before** calling `load(c)`.
- Maps `null` / `undefined` from `load(c)` to `404`.
- Attaches the loaded target for reuse via `getAuthorizedTarget<T>(c)` so handlers avoid duplicate DB reads.
- Brands middleware with `AUTHORIZATION_GUARD` for compile-time route guards and `isAuthorizationGuard()` tests.

---

## Advanced patterns

Because policies are plain TypeScript functions over your own `Actor` and `Target` types, complex access models (hierarchies, delegated staff assignments, tenant isolation, feature grants) compose cleanly without changing the engine.

### 1. Multi-tier hierarchy + assignment-based staff (FOS / Support)

Model a channel hierarchy (`admin → super_distributor → distributor → retailer`) alongside delegated field/support staff (`admin_support`, `sd_fos`, `dist_fos`) who only act on explicitly assigned accounts with a minimal permission subset:

```ts
type Role =
  | "admin"
  | "admin_support"
  | "super_distributor"
  | "sd_fos"
  | "distributor"
  | "dist_fos"
  | "retailer";

type StaffGrant = "users:support" | "settings:basic" | "kyc:review";

interface ChannelActor {
  readonly id: string;
  readonly role: Role;
  readonly status: "active" | "inactive" | "locked";
  /** For FOS/staff: the upline account they work under (e.g. a super_distributor or distributor ID). */
  readonly employerId: string | null;
  /** Optional fine-grained capabilities granted to this staff member. */
  readonly grants: readonly StaffGrant[];
}

interface AccountTarget {
  readonly id: string;
  readonly tier: "admin" | "super_distributor" | "distributor" | "retailer";
  /** Direct parent in the hierarchy (e.g. retailer's distributorId, distributor's superDistributorId). */
  readonly parentId: string | null;
  /** Top distributor ancestor (lets a super_distributor reach transitive retailers in O(1)). */
  readonly superDistributorId: string | null;
  /**
   * Computed live in the route's SQL loader via an indexed join on `staff_assignments(staff_id, account_id)`.
   * Avoid storing assigned ID arrays in the session: they go stale and do not scale.
   */
  readonly assignedToActor: boolean;
}
```

Write small, testable domain helpers and compose them into flat policies:

```ts
const hasGrant = (actor: ChannelActor, grant: StaffGrant) =>
  actor.grants.includes(grant);

/** Strict downward ownership in the primary hierarchy. */
const isInDownline = (actor: ChannelActor, target: AccountTarget): boolean => {
  if (actor.role === "admin") {
    return true;
  }

  if (actor.role === "super_distributor") {
    return (
      target.parentId === actor.id || target.superDistributorId === actor.id
    );
  }

  if (actor.role === "distributor") {
    return target.tier === "retailer" && target.parentId === actor.id;
  }

  return false;
};

/** Delegated staff access: requires BOTH a live DB assignment AND matching employer/tier bounds. */
const isAssignedStaff = (
  actor: ChannelActor,
  target: AccountTarget
): boolean => {
  if (!target.assignedToActor) {
    return false;
  }

  if (actor.role === "admin_support") {
    return target.tier !== "admin";
  }

  if (actor.role === "sd_fos") {
    return (
      target.tier === "distributor" &&
      actor.employerId !== null &&
      target.parentId === actor.employerId
    );
  }

  if (actor.role === "dist_fos") {
    return (
      target.tier === "retailer" &&
      actor.employerId !== null &&
      target.parentId === actor.employerId
    );
  }

  return false;
};

export const channelAuthz = createAuthorizer({
  isActive: (actor: ChannelActor) => actor.status === "active",
  policies: {
    // Tier-specific collection routes (list queries still filter in SQL — see pattern #2)
    "distributor:list": (a: ChannelActor) =>
      a.role === "admin" ||
      a.role === "admin_support" ||
      a.role === "super_distributor" ||
      a.role === "sd_fos",

    "retailer:list": (a: ChannelActor) =>
      a.role === "admin" ||
      a.role === "admin_support" ||
      a.role === "super_distributor" ||
      a.role === "distributor" ||
      a.role === "dist_fos",

    // Minimal FOS / support subset: read & basic settings on assigned accounts
    "account:view": (a: ChannelActor, t: AccountTarget) =>
      t.id === a.id || isInDownline(a, t) || isAssignedStaff(a, t),

    "account:update-basic-settings": (a: ChannelActor, t: AccountTarget) =>
      isInDownline(a, t) ||
      (isAssignedStaff(a, t) && hasGrant(a, "settings:basic")),

    "account:support-unlock": (a: ChannelActor, t: AccountTarget) =>
      isInDownline(a, t) ||
      (isAssignedStaff(a, t) && hasGrant(a, "users:support")),

    // Sensitive actions: hierarchy ONLY — FOS and support staff are excluded
    "distributor:update-commission": (a: ChannelActor, t: AccountTarget) =>
      t.tier === "distributor" &&
      (a.role === "admin" ||
        (a.role === "super_distributor" && t.parentId === a.id)),

    "account:deactivate": (a: ChannelActor, t: AccountTarget) =>
      t.id !== a.id && isInDownline(a, t),
  },
});
```

#### Loading `assignedToActor` cleanly in one SQL query

Pair `precheck` (reject ineligible roles before querying Postgres) with a single indexed query that loads the target and checks assignment in one round-trip:

```sql
-- packages/db/src/queries/accounts/get_account_for_actor.sql
SELECT
  a.id,
  a.tier,
  a.parent_id,
  a.super_distributor_id,
  EXISTS (
    SELECT 1
    FROM staff_assignments sa
    WHERE sa.staff_user_id = :actor_id
      AND sa.account_id = a.id
      AND sa.revoked_at IS NULL
  ) AS assigned_to_actor
FROM accounts a
WHERE a.id = :account_id
LIMIT 1;
```

```ts
// Route guard
guard: authorize("account:update-basic-settings", {
  precheck: (actor) => actor.role !== "retailer",
  load: (c) =>
    getAccountForActor.run(db, {
      account_id: c.req.param("accountId"),
      actor_id: c.var.actor.id,
    }),
});
```

### 2. Collection (`GET /list`) endpoints: guard eligibility, filter in SQL

Never load thousands of rows and filter them with `can(...)` in JavaScript. Use `authorize(...)` on the route to enforce _who can call the endpoint_, then derive a typed SQL filter from `actor`:

```ts
type DistributorScope =
  | { kind: "all" }
  | { kind: "by_parent"; parentId: string }
  | { kind: "assigned_to"; staffId: string; employerId: string };

const distributorScopeFor = (actor: ChannelActor): DistributorScope => {
  if (actor.role === "admin") {
    return { kind: "all" };
  }

  if (actor.role === "super_distributor") {
    return { kind: "by_parent", parentId: actor.id };
  }

  if (actor.role === "sd_fos" && actor.employerId) {
    return {
      employerId: actor.employerId,
      kind: "assigned_to",
      staffId: actor.id,
    };
  }

  throw new AuthorizationError("FORBIDDEN", "distributor:list");
};
```

### 3. Sharing policies with the React frontend

Because `createAuthorizer` is synchronous and zero-dependency, `apps/web` runs the exact same policy functions via `forActor(actor)`:

- For untargeted navigation/routes: `can("distributor:list")` or `<Authorized permission="distributor:list">`.
- For record-level buttons (where the detail/list API returns `{ id, tier, parentId, superDistributorId, assignedToActor }`): `can("account:update-basic-settings", account)` and `can("distributor:update-commission", account)` — zero duplicated role or assignment logic in UI components.
