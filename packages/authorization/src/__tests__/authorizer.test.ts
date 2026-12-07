import { describe, expect, it } from "vitest";

import {
  AuthorizationError,
  createAuthorizer,
  hasAllRoles,
  hasAnyRole,
  hasRole,
} from "../index";
import type { PolicyDecision } from "../index";

type Role = "admin" | "editor" | "user";

interface TestActor {
  readonly emailVerified?: boolean;
  readonly id: string;
  readonly roles: readonly Role[];
  readonly status: "active" | "inactive" | "locked";
}

interface DocumentTarget {
  readonly id: string;
  readonly locked?: boolean;
  readonly ownerId: string;
}

const isAdmin = (actor: TestActor) => hasRole(actor, "admin");

const isOwner = (actor: TestActor, target: DocumentTarget) =>
  target.ownerId === actor.id;

const authz = createAuthorizer<TestActor>()({
  globalDeny: (actor) => actor.status !== "active",
  policies: (p) => ({
    audit: {
      list: p.roles("admin"),
    },
    billing: {
      manage: (actor) => isAdmin(actor) && Boolean(actor.emailVerified),
    },
    doc: {
      archive: p.target<DocumentTarget>({
        deny: (_actor, target) => Boolean(target.locked),
        roles: ["admin", "editor"],
      }),
      create: p.roles(["admin", "editor"]),
      delete: p.target<DocumentTarget>({
        allow: (actor, target) => isAdmin(actor) || isOwner(actor, target),
        deny: (_actor, target) => Boolean(target.locked),
        precheck: (actor) => hasAnyRole(actor, ["admin", "editor", "user"]),
      }),
      list: p.authenticated(),
      update: p.target<DocumentTarget>({
        allow: (actor, target) => isAdmin(actor) || isOwner(actor, target),
        roles: ["admin", "editor", "user"],
      }),
    },
    secret: {
      read: p.rule({
        deny: (actor) => !actor.emailVerified,
        roles: "admin",
      }),
    },
  }),
});

const admin: TestActor = {
  emailVerified: true,
  id: "usr_admin",
  roles: ["admin"],
  status: "active",
};

const editor: TestActor = {
  emailVerified: true,
  id: "usr_editor",
  roles: ["editor"],
  status: "active",
};

const member: TestActor = {
  emailVerified: false,
  id: "usr_member",
  roles: ["user"],
  status: "active",
};

const inactiveAdmin: TestActor = {
  emailVerified: true,
  id: "usr_inactive",
  roles: ["admin"],
  status: "inactive",
};

const captureAuthorizationError = (
  fn: () => void
): AuthorizationError | null => {
  try {
    fn();

    return null;
  } catch (error) {
    return error instanceof AuthorizationError ? error : null;
  }
};

describe("role helpers", () => {
  it("check single, any, and all roles accurately", () => {
    const dual: TestActor = { ...admin, roles: ["admin", "editor"] };

    expect(hasRole(dual, "editor")).toBeTruthy();
    expect(hasAnyRole(member, ["admin", "editor"])).toBeFalsy();
    expect(hasAllRoles(dual, ["admin", "editor"])).toBeTruthy();
    expect(hasAllRoles(admin, ["admin", "editor"])).toBeFalsy();
    expect(hasAllRoles(admin, [])).toBeFalsy();
  });
});

describe("createAuthorizer evaluation", () => {
  it("denies unauthenticated and globally denied actors before resource rules", () => {
    expect(authz.evaluate(null, "doc", "list")).toStrictEqual({
      allowed: false,
      reason: "UNAUTHENTICATED",
    });
    expect(authz.evaluate(undefined, "audit", "list")).toStrictEqual({
      allowed: false,
      reason: "UNAUTHENTICATED",
    });
    expect(authz.evaluate(inactiveAdmin, "doc", "list")).toStrictEqual({
      allowed: false,
      reason: "GLOBAL_DENY",
    });
    expect(authz.can(inactiveAdmin, "audit", "list")).toBeFalsy();
  });

  it("evaluates single-role, multi-role, authenticated, and bare-function rules", () => {
    expect(authz.can(admin, "audit", "list")).toBeTruthy();
    expect(authz.can(member, "audit", "list")).toBeFalsy();
    expect(authz.can(editor, "doc", "create")).toBeTruthy();
    expect(authz.can(member, "doc", "list")).toBeTruthy();
    expect(authz.can(admin, "billing", "manage")).toBeTruthy();
  });

  it("enforces deny-first on untargeted rules", () => {
    const unverifiedAdmin: TestActor = { ...admin, emailVerified: false };

    expect(authz.evaluate(admin, "secret", "read")).toStrictEqual({
      allowed: true,
    });
    expect(authz.evaluate(unverifiedAdmin, "secret", "read")).toStrictEqual({
      allowed: false,
      reason: "EXPLICIT_DENY",
    });
    expect(authz.evaluate(member, "secret", "read")).toStrictEqual({
      allowed: false,
      reason: "DENIED",
    });
  });

  it("evaluates target-scoped allow and deny-first rules", () => {
    const ownDoc: DocumentTarget = { id: "doc_1", ownerId: member.id };
    const otherDoc: DocumentTarget = { id: "doc_2", ownerId: editor.id };

    const lockedDoc: DocumentTarget = {
      id: "doc_3",
      locked: true,
      ownerId: member.id,
    };

    expect(authz.can(member, "doc", "update", ownDoc)).toBeTruthy();
    expect(authz.can(member, "doc", "update", otherDoc)).toBeFalsy();
    expect(authz.can(admin, "doc", "update", otherDoc)).toBeTruthy();
    expect(authz.evaluate(admin, "doc", "archive", lockedDoc)).toStrictEqual({
      allowed: false,
      reason: "EXPLICIT_DENY",
    });
    expect(authz.evaluate(admin, "doc", "delete", lockedDoc)).toStrictEqual({
      allowed: false,
      reason: "EXPLICIT_DENY",
    });
  });

  it("evaluates actor-only prechecks with canAttempt before target loading", () => {
    const roleless: TestActor = { id: "usr_none", roles: [], status: "active" };

    expect(authz.canAttempt(admin, "doc", "archive")).toStrictEqual({
      allowed: true,
    });
    expect(authz.canAttempt(member, "doc", "archive")).toStrictEqual({
      allowed: false,
      reason: "DENIED",
    });
    expect(authz.canAttempt(roleless, "doc", "delete")).toStrictEqual({
      allowed: false,
      reason: "DENIED",
    });
    expect(authz.canAttempt(inactiveAdmin, "doc", "archive")).toStrictEqual({
      allowed: false,
      reason: "GLOBAL_DENY",
    });
  });

  it("evaluates untargeted permission keys in O(1) via canPermission", () => {
    expect(authz.canPermission(admin, "audit:list")).toBeTruthy();
    expect(authz.canPermission(member, "audit:list")).toBeFalsy();
    expect(authz.canPermission(member, "doc:list")).toBeTruthy();
    expect(authz.canPermission(inactiveAdmin, "doc:list")).toBeFalsy();
    expect(authz.canPermission(null, "doc:list")).toBeFalsy();
  });

  it("throws AuthorizationError from assertCan with structured context", () => {
    expect(() => authz.assertCan(admin, "audit", "list")).not.toThrow();

    const caught = captureAuthorizationError(() => {
      authz.assertCan(member, "audit", "list");
    });

    expect(caught).toBeInstanceOf(AuthorizationError);
    expect(caught?.reason).toBe("DENIED");
    expect(caught?.resource).toBe("audit");
    expect(caught?.action).toBe("list");
  });

  it("fails closed on thrown predicates, missing targets, and prototype keys", () => {
    const boom = new Error("predicate exploded");

    const faulty = createAuthorizer<TestActor>()({
      globalDeny: [
        () => false,
        (actor) => {
          if (actor.id === "usr_boom") {
            throw boom;
          }

          return false;
        },
      ],
      policies: (p) => ({
        item: {
          crash: p.target<DocumentTarget>({
            allow: () => {
              throw boom;
            },
          }),
        },
      }),
    });

    const boomActor: TestActor = { ...admin, id: "usr_boom" };

    expect(
      faulty.evaluate(boomActor, "item", "crash", { id: "1", ownerId: "1" })
    ).toStrictEqual({
      allowed: false,
      cause: boom,
      reason: "EVALUATION_ERROR",
    });
    expect(
      faulty.evaluate(admin, "item", "crash", { id: "1", ownerId: "1" })
    ).toStrictEqual({
      allowed: false,
      cause: boom,
      reason: "EVALUATION_ERROR",
    });

    // SAFETY: intentionally bypassing compile-time CanArgs in this test to verify runtime fail-closed guards.
    const untypedEval = authz.evaluate as (
      actor: TestActor,
      resource: string,
      action: string,
      target?: DocumentTarget
    ) => PolicyDecision;

    expect(untypedEval(admin, "doc", "update")).toStrictEqual({
      allowed: false,
      reason: "DENIED",
    });
    expect(untypedEval(admin, "toString", "valueOf")).toStrictEqual({
      allowed: false,
      reason: "DENIED",
    });
  });

  it("binds an actor once via forActor and caches global deny evaluation", () => {
    const adminAuth = authz.forActor(admin);
    const inactiveAuth = authz.forActor(inactiveAdmin);
    const anonAuth = authz.forActor(null);

    expect(adminAuth.can("audit", "list")).toBeTruthy();
    expect(
      adminAuth.can("doc", "archive", { id: "1", locked: true, ownerId: "x" })
    ).toBeFalsy();
    expect(adminAuth.canPermission("audit:list")).toBeTruthy();
    expect(inactiveAuth.evaluate("audit", "list")).toStrictEqual({
      allowed: false,
      reason: "GLOBAL_DENY",
    });
    expect(anonAuth.evaluate("audit", "list")).toStrictEqual({
      allowed: false,
      reason: "UNAUTHENTICATED",
    });
  });

  it("rejects empty role requirements at configuration time", () => {
    expect(() =>
      createAuthorizer<TestActor>()({
        policies: (p) => ({
          bad: {
            list: p.roles([]),
          },
        }),
      })
    ).toThrow("Role requirement array must not be empty.");
  });

  it("enforces target and permission contracts at compile time", () => {
    const ownDoc: DocumentTarget = { id: "doc_1", ownerId: admin.id };

    const checkTypes = () => {
      // @ts-expect-error -- targeted action requires a target argument
      authz.can(admin, "doc", "update");
      // @ts-expect-error -- untargeted action rejects a target argument
      authz.can(admin, "audit", "list", ownDoc);
      // @ts-expect-error -- targeted permission key is excluded from canPermission
      authz.canPermission(admin, "doc:update");
    };

    expect(checkTypes).toBeTypeOf("function");
  });
});
