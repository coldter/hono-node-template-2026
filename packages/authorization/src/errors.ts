import type { DenyReason } from "./types";

export interface AuthorizationErrorContext {
  readonly action: string;
  readonly cause?: unknown;
  readonly resource: string;
}

export class AuthorizationError extends Error {
  readonly action: string;
  readonly reason: DenyReason;
  readonly resource: string;

  constructor(reason: DenyReason, context: AuthorizationErrorContext) {
    super(
      `Authorization denied (${reason}) for ${context.resource}:${context.action}`,
      context.cause === undefined ? undefined : { cause: context.cause }
    );
    this.name = "AuthorizationError";
    this.reason = reason;
    this.resource = context.resource;
    this.action = context.action;
  }
}
