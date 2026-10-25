/* oxlint-disable vitest/prefer-to-be-truthy, vitest/prefer-to-be-falsy -- strict boolean assertions are intentional */
import { APIError } from "better-auth/api";
import { describe, expect, it } from "vitest";

import { isCredentialFailure } from "@/modules/auth/plugins/login-security";

const apiError = (
  status: "FORBIDDEN" | "TOO_MANY_REQUESTS" | "UNAUTHORIZED",
  code?: string
) => new APIError(status, { code, message: "sign-in failure" });

describe("login lockout failure classification", () => {
  it("counts invalid email or password failures", () => {
    expect(
      isCredentialFailure(apiError("UNAUTHORIZED", "INVALID_EMAIL_OR_PASSWORD"))
    ).toBe(true);
  });

  it("ignores non-credential authentication failures", () => {
    expect(
      isCredentialFailure(apiError("UNAUTHORIZED", "FAILED_TO_CREATE_SESSION"))
    ).toBe(false);
    expect(isCredentialFailure(apiError("UNAUTHORIZED"))).toBe(false);
    expect(
      isCredentialFailure(apiError("FORBIDDEN", "USER_NOT_VERIFIED"))
    ).toBe(false);
    expect(
      isCredentialFailure(apiError("FORBIDDEN", "INVALID_EMAIL_OR_PASSWORD"))
    ).toBe(false);
  });

  it("ignores rate-limit, missing, and non-API errors", () => {
    expect(isCredentialFailure(apiError("TOO_MANY_REQUESTS"))).toBe(false);
    expect(isCredentialFailure(undefined)).toBe(false);
    expect(isCredentialFailure(new Error("unexpected"))).toBe(false);
    expect(isCredentialFailure({ status: "UNAUTHORIZED" })).toBe(false);
  });
});
