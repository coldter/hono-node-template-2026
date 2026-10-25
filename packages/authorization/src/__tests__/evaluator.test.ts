/* oxlint-disable vitest/prefer-to-be-truthy, vitest/prefer-to-be-falsy -- strict boolean assertions are intentional */
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  createOwnerCondition,
  createSelfTargetCondition,
  principalNotActive,
} from "../conditions";
import { evaluate, evaluateOptimistic } from "../evaluator";
import type { EvaluateInput } from "../evaluator";
import type {
  Condition,
  PolicyDecision,
  PolicyRule,
  Principal,
} from "../types";

const allowRule = (
  roles: string[] | "*",
  actions: string[] | "*",
  conditions: Condition<never>[] = []
): PolicyRule<never> => {
  const roleLabel = roles === "*" ? "*" : roles.join(",");
  const actionLabel = actions === "*" ? "*" : actions.join(",");

  return {
    actions,
    conditions,
    effect: "allow",
    label: `allow:${roleLabel}:${actionLabel}`,
    roles,
  };
};

const denyRule = (
  roles: string[] | "*",
  actions: string[] | "*",
  conditions: Condition<never>[] = []
): PolicyRule<never> => {
  const roleLabel = roles === "*" ? "*" : roles.join(",");
  const actionLabel = actions === "*" ? "*" : actions.join(",");

  return {
    actions,
    conditions,
    effect: "deny",
    label: `deny:${roleLabel}:${actionLabel}`,
    roles,
  };
};

const activePrincipal: Principal = {
  attributes: { status: "active" },
  id: "usr_1",
  roles: ["user"],
};

const inactivePrincipal: Principal = {
  attributes: { status: "inactive" },
  id: "usr_2",
  roles: ["user"],
};

const orgPrincipal: Principal = {
  attributes: { status: "active" },
  id: "usr_org",
  organization: { id: "org_1", role: "editor" },
  roles: ["member"],
};

const noOrgPrincipal: Principal = {
  attributes: { status: "active" },
  id: "usr_no_org",
  roles: ["member"],
};

const systemAdminPrincipal: Principal = {
  attributes: { status: "active" },
  id: "usr_sa",
  roles: ["system_admin"],
};

const resolveOrganization = (
  resource: { orgId?: string | null } | undefined
): string | null | undefined => resource?.orgId;

const ownerCondition = (): Condition<{ ownerId: string }> =>
  createOwnerCondition<{ ownerId: string }>((resource) => resource.ownerId);

const selfTargetCondition = (): Condition<{ id: string }> =>
  createSelfTargetCondition<{ id: string }>();

const asyncFalseCondition = (): Condition => ({
  effect: "requires_resource",
  evaluate: () => Promise.resolve(false),
  label: "where:asyncFalse",
  type: "where",
});

const throwingCondition = (cause: unknown): Condition => ({
  effect: "principal_only",
  evaluate(): boolean {
    throw cause;
  },
  label: "where:throws",
  type: "where",
});

const defaults = {
  action: "read",
  globalPolicies: [],
  resourcePolicies: [],
  systemAdminRoles: [],
} satisfies Omit<EvaluateInput, "principal">;

const expectEvaluationError = (
  result: PolicyDecision,
  cause: unknown
): void => {
  expect(result).toMatchObject({ allowed: false, reason: "EVALUATION_ERROR" });

  if (result.allowed) {
    throw new Error("expected a denied policy decision");
  }

  expect(result.cause).toBe(cause);
};

describe(evaluate, () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("denies unauthenticated and unmatched requests with explicit reasons", async () => {
    const unauthenticated = await evaluate({ ...defaults, principal: null });
    expect(unauthenticated).toStrictEqual({
      allowed: false,
      reason: "UNAUTHENTICATED",
    });

    const unmatched = await evaluate({
      ...defaults,
      action: "delete",
      principal: activePrincipal,
      resourcePolicies: [allowRule(["admin"], ["delete"])],
    });

    expect(unmatched).toStrictEqual({
      allowed: false,
      reason: "NO_MATCHING_POLICY",
    });
  });

  it("applies global and resource deny precedence over allows", async () => {
    const globalDeny = await evaluate({
      ...defaults,
      globalPolicies: [denyRule("*", "*", [principalNotActive()])],
      principal: inactivePrincipal,
      resourcePolicies: [allowRule(["user"], ["read"])],
    });

    expect(globalDeny).toStrictEqual({
      allowed: false,
      matchedPolicy: "deny:*:*",
      reason: "GLOBAL_DENY",
    });

    const explicitDeny = await evaluate({
      ...defaults,
      principal: activePrincipal,
      resourcePolicies: [
        allowRule(["user"], ["read"]),
        denyRule(["user"], ["read"]),
      ],
    });

    expect(explicitDeny).toStrictEqual({
      allowed: false,
      matchedPolicy: "deny:user:read",
      reason: "EXPLICIT_DENY",
    });
  });

  it("matches wildcard roles and actions", async () => {
    const wildcardRole = await evaluate({
      ...defaults,
      principal: activePrincipal,
      resourcePolicies: [allowRule("*", ["read"])],
    });

    expect(wildcardRole).toStrictEqual({
      allowed: true,
      matchedPolicy: "allow:*:read",
    });

    const wildcardAction = await evaluate({
      ...defaults,
      action: "anything",
      principal: activePrincipal,
      resourcePolicies: [allowRule(["user"], "*")],
    });

    expect(wildcardAction).toStrictEqual({
      allowed: true,
      matchedPolicy: "allow:user:*",
    });
  });

  it("resolves owner and self-target conditions against the resource", async () => {
    const ownerWithoutResource = await evaluate({
      ...defaults,
      principal: activePrincipal,
      resourcePolicies: [allowRule(["user"], ["read"], [ownerCondition()])],
    });

    expect(ownerWithoutResource).toStrictEqual({
      allowed: false,
      reason: "NO_MATCHING_POLICY",
    });

    const ownerMatch = await evaluate({
      ...defaults,
      principal: activePrincipal,
      resource: { ownerId: "usr_1" },
      resourcePolicies: [allowRule(["user"], ["read"], [ownerCondition()])],
    });

    expect(ownerMatch.allowed).toBe(true);

    const ownerMismatch = await evaluate({
      ...defaults,
      principal: activePrincipal,
      resource: { ownerId: "usr_other" },
      resourcePolicies: [allowRule(["user"], ["read"], [ownerCondition()])],
    });

    expect(ownerMismatch).toStrictEqual({
      allowed: false,
      reason: "NO_MATCHING_POLICY",
    });
  });

  it("requires every AND condition to pass and awaits async conditions", async () => {
    const bothConditionsMatch = await evaluate({
      ...defaults,
      principal: activePrincipal,
      resource: { id: "usr_1", ownerId: "usr_1" },
      resourcePolicies: [
        allowRule(
          ["user"],
          ["read"],
          [ownerCondition(), selfTargetCondition()]
        ),
      ],
    });

    expect(bothConditionsMatch.allowed).toBe(true);

    const secondConditionFails = await evaluate({
      ...defaults,
      principal: activePrincipal,
      resource: { id: "usr_other", ownerId: "usr_1" },
      resourcePolicies: [
        allowRule(
          ["user"],
          ["read"],
          [ownerCondition(), selfTargetCondition()]
        ),
      ],
    });

    expect(secondConditionFails).toStrictEqual({
      allowed: false,
      reason: "NO_MATCHING_POLICY",
    });

    const asyncFalse = await evaluate({
      ...defaults,
      principal: activePrincipal,
      resource: { id: "x" },
      resourcePolicies: [
        allowRule(["user"], ["read"], [asyncFalseCondition()]),
      ],
    });

    expect(asyncFalse).toStrictEqual({
      allowed: false,
      reason: "NO_MATCHING_POLICY",
    });
  });

  it("fails closed when a condition throws and preserves the original cause", async () => {
    expect.hasAssertions();

    vi.spyOn(console, "error").mockReturnValue(undefined);
    const cause = new Error("boom");

    const result = await evaluate({
      ...defaults,
      principal: activePrincipal,
      resourcePolicies: [
        allowRule(["user"], ["read"], [throwingCondition(cause)]),
        allowRule(["user"], ["read"]),
      ],
    });

    expectEvaluationError(result, cause);

    const objectCause = { code: "CONDITION_FAILED" };

    const nonErrorResult = await evaluate({
      ...defaults,
      principal: activePrincipal,
      resourcePolicies: [
        allowRule(["user"], ["read"], [throwingCondition(objectCause)]),
      ],
    });

    expectEvaluationError(nonErrorResult, objectCause);

    const optimisticResult = await evaluateOptimistic({
      ...defaults,
      principal: activePrincipal,
      resourcePolicies: [
        allowRule(
          ["user"],
          ["read"],
          [ownerCondition(), throwingCondition(cause)]
        ),
      ],
    });

    expectEvaluationError(optimisticResult, cause);
  });

  it("permits matching org context, system-admin bypass, and unscoped checks", async () => {
    const matchedOrg = await evaluate({
      ...defaults,
      principal: orgPrincipal,
      resolveOrganization,
      resource: { orgId: "org_1" },
      resourcePolicies: [allowRule(["member"], ["read"])],
      systemAdminRoles: ["system_admin"],
    });

    expect(matchedOrg.allowed).toBe(true);

    const systemAdminBypass = await evaluate({
      ...defaults,
      principal: systemAdminPrincipal,
      resolveOrganization,
      resource: { orgId: "org_other" },
      resourcePolicies: [allowRule(["system_admin"], ["read"])],
      systemAdminRoles: ["system_admin"],
    });

    expect(systemAdminBypass.allowed).toBe(true);

    const withoutResolver = await evaluate({
      ...defaults,
      principal: noOrgPrincipal,
      resource: { orgId: "org_1" },
      resourcePolicies: [allowRule(["member"], ["read"])],
    });

    expect(withoutResolver.allowed).toBe(true);

    const withoutResource = await evaluate({
      ...defaults,
      principal: noOrgPrincipal,
      resolveOrganization,
      resourcePolicies: [allowRule(["member"], ["read"])],
    });

    expect(withoutResource.allowed).toBe(true);
  });

  it("denies org-scoped requests with the specific reason and preserves resolver failures", async () => {
    const orgOptions = {
      ...defaults,
      resolveOrganization,
      resourcePolicies: [allowRule(["member"], ["read"])],
      systemAdminRoles: ["system_admin"],
    };

    const missingContext = await evaluate({
      ...orgOptions,
      principal: noOrgPrincipal,
      resource: { orgId: "org_1" },
    });

    expect(missingContext).toStrictEqual({
      allowed: false,
      reason: "ORG_CONTEXT_MISSING",
    });

    const resolutionFailed = await evaluate({
      ...orgOptions,
      principal: orgPrincipal,
      resource: { orgId: null },
    });

    expect(resolutionFailed).toStrictEqual({
      allowed: false,
      reason: "ORG_RESOLUTION_FAILED",
    });

    const mismatch = await evaluate({
      ...orgOptions,
      principal: orgPrincipal,
      resource: { orgId: "org_other" },
    });

    expect(mismatch).toStrictEqual({
      allowed: false,
      reason: "TENANT_MISMATCH",
    });

    vi.spyOn(console, "error").mockReturnValue(undefined);
    const cause = new Error("org lookup failed");

    const resolverFailure = await evaluate({
      ...orgOptions,
      principal: orgPrincipal,
      resolveOrganization: () => {
        throw cause;
      },
      resource: { orgId: "org_1" },
    });

    expectEvaluationError(resolverFailure, cause);
  });
});

describe(evaluateOptimistic, () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("skips requires_resource conditions while evaluating principal-only conditions", async () => {
    const conditionalAllow = await evaluateOptimistic({
      ...defaults,
      principal: activePrincipal,
      resourcePolicies: [allowRule(["user"], ["read"], [ownerCondition()])],
    });

    expect(conditionalAllow).toStrictEqual({
      allowed: true,
      matchedPolicy: "allow:user:read",
    });

    const globalDeny = await evaluateOptimistic({
      ...defaults,
      globalPolicies: [denyRule("*", "*", [principalNotActive()])],
      principal: inactivePrincipal,
      resourcePolicies: [allowRule(["user"], ["read"], [ownerCondition()])],
    });

    expect(globalDeny).toStrictEqual({
      allowed: false,
      matchedPolicy: "deny:*:*",
      reason: "GLOBAL_DENY",
    });
  });
});
