import { PolicyRuleBuilder } from "./policy-rule-builder";
import type { PolicyActionStage } from "./policy-rule-builder";

export class PolicyBuilder<
  TResource,
  TRole extends string,
  TOrgRole extends string,
  TAction extends string,
> {
  private readonly opts: {
    resolveOwner?: (resource: TResource) => string;
    validOrgRoles?: readonly string[];
  };

  constructor(opts: {
    resolveOwner?: (resource: TResource) => string;
    validOrgRoles?: readonly string[];
  }) {
    this.opts = opts;
  }

  allow(
    role: TRole | "*"
  ): PolicyActionStage<TResource, TRole, TOrgRole, TAction> {
    const roles = role === "*" ? ("*" as const) : [role];

    return new PolicyRuleBuilder<TResource, TRole, TOrgRole, TAction>(
      "allow",
      roles,
      this.opts
    );
  }

  deny(
    role: TRole | "*"
  ): PolicyActionStage<TResource, TRole, TOrgRole, TAction> {
    const roles = role === "*" ? ("*" as const) : [role];

    return new PolicyRuleBuilder<TResource, TRole, TOrgRole, TAction>(
      "deny",
      roles,
      this.opts
    );
  }
}
