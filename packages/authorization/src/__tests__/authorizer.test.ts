import { describe, expect, it } from "vitest";

import { AuthorizationError, createAuthorizer } from "../index";
import type { PolicyDecision } from "../index";

interface TestActor {
  readonly emailVerified?: boolean;
  readonly id: string;
  readonly roles: readonly ("admin" | "editor" | "user")[];
  readonly status: "active" | "inactive" | "locked";
}

interface DocumentTarget {
  readonly id: string;
  readonly locked?: boolean;
  readonly ownerId: string;
}

const isAdmin = (actor: TestActor) => actor.roles.includes("admin");

const isOwner = (actor: TestActor, target: DocumentTarget) =>
  target.ownerId === actor.id;

const authz = createAuthorizer({
  isActive: (actor: TestActor) => actor.status === "active",
  policies: {
    "audit:list": isAdmin,
    "billing:manage": (actor: TestActor) =>
      isAdmin(actor) && Boolean(actor.emailVerified),
    "doc:archive": (actor: TestActor, target: DocumentTarget) =>
      (isAdmin(actor) || actor.roles.includes("editor")) && !target.locked,
    "doc:list": () => true,
    "doc:update": (actor: TestActor, target: DocumentTarget) =>
      isAdmin(actor) || isOwner(actor, target),
  },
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

describe(createAuthorizer, () => {
  it("denies unauthenticated and inactive actors before running policies", () => {
    expect(authz.evaluate(null, "doc:list")).toStrictEqual({
      allowed: false,
      reason: "UNAUTHENTICATED",
    });
    expect(authz.evaluate(undefined, "audit:list")).toStrictEqual({
      allowed: false,
      reason: "UNAUTHENTICATED",
    });
    expect(authz.evaluate(inactiveAdmin, "doc:list")).toStrictEqual({
      allowed: false,
      reason: "INACTIVE",
    });
    expect(authz.can(inactiveAdmin, "audit:list")).toBeFalsy();
  });

  it("evaluates untargeted 0-arg and 1-arg policy functions", () => {
    expect(authz.can(admin, "audit:list")).toBeTruthy();
    expect(authz.can(member, "audit:list")).toBeFalsy();
    expect(authz.can(member, "doc:list")).toBeTruthy();
    expect(authz.can(admin, "billing:manage")).toBeTruthy();
    expect(
      authz.can({ ...admin, emailVerified: false }, "billing:manage")
    ).toBeFalsy();
  });

  it("evaluates target-scoped policy functions", () => {
    const ownDoc: DocumentTarget = { id: "doc_1", ownerId: member.id };
    const otherDoc: DocumentTarget = { id: "doc_2", ownerId: editor.id };

    const lockedDoc: DocumentTarget = {
      id: "doc_3",
      locked: true,
      ownerId: member.id,
    };

    expect(authz.can(member, "doc:update", ownDoc)).toBeTruthy();
    expect(authz.can(member, "doc:update", otherDoc)).toBeFalsy();
    expect(authz.can(admin, "doc:update", otherDoc)).toBeTruthy();
    expect(authz.can(editor, "doc:archive", otherDoc)).toBeTruthy();
    expect(authz.can(admin, "doc:archive", lockedDoc)).toBeFalsy();
  });

  it("throws AuthorizationError from assertCan with reason and permission", () => {
    expect(() => authz.assertCan(admin, "audit:list")).not.toThrow();

    const caught = captureAuthorizationError(() => {
      authz.assertCan(member, "audit:list");
    });

    expect(caught).toBeInstanceOf(AuthorizationError);
    expect(caught?.reason).toBe("FORBIDDEN");
    expect(caught?.permission).toBe("audit:list");
  });

  it("binds an actor once via forActor", () => {
    const adminAuth = authz.forActor(admin);
    const inactiveAuth = authz.forActor(inactiveAdmin);
    const anonAuth = authz.forActor(null);

    expect(adminAuth.can("audit:list")).toBeTruthy();
    expect(
      adminAuth.can("doc:archive", { id: "1", locked: true, ownerId: "x" })
    ).toBeFalsy();
    expect(inactiveAuth.evaluate("audit:list")).toStrictEqual({
      allowed: false,
      reason: "INACTIVE",
    });
    expect(anonAuth.evaluate("audit:list")).toStrictEqual({
      allowed: false,
      reason: "UNAUTHENTICATED",
    });
  });

  it("fails closed on thrown predicates, missing targets, and unknown keys", () => {
    const boom = new Error("predicate exploded");

    const faulty = createAuthorizer({
      isActive: (actor: TestActor) => {
        if (actor.id === "usr_boom") {
          throw boom;
        }

        return true;
      },
      policies: {
        "item:crash": (_actor: TestActor, _target: DocumentTarget) => {
          throw boom;
        },
      },
    });

    expect(
      faulty.evaluate({ ...admin, id: "usr_boom" }, "item:crash", {
        id: "1",
        ownerId: "1",
      })
    ).toStrictEqual({
      allowed: false,
      cause: boom,
      reason: "EVALUATION_ERROR",
    });
    expect(
      faulty.evaluate(admin, "item:crash", { id: "1", ownerId: "1" })
    ).toStrictEqual({
      allowed: false,
      cause: boom,
      reason: "EVALUATION_ERROR",
    });

    // SAFETY: intentionally bypassing compile-time CheckArgs to verify runtime fail-closed guards.
    const untypedEval = authz.evaluate as (
      actor: TestActor,
      permission: string,
      target?: DocumentTarget
    ) => PolicyDecision;

    expect(untypedEval(admin, "doc:update")).toStrictEqual({
      allowed: false,
      reason: "FORBIDDEN",
    });
    expect(untypedEval(admin, "toString")).toStrictEqual({
      allowed: false,
      reason: "FORBIDDEN",
    });
  });

  it("enforces target contracts at compile time", () => {
    const ownDoc: DocumentTarget = { id: "doc_1", ownerId: admin.id };

    const checkTypes = () => {
      // @ts-expect-error -- targeted permission requires a target argument
      authz.can(admin, "doc:update");
      // @ts-expect-error -- untargeted permission rejects a target argument
      authz.can(admin, "audit:list", ownDoc);
    };

    expect(checkTypes).toBeTypeOf("function");
  });
});
