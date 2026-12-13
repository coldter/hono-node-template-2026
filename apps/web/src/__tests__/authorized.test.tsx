import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";

import { render, screen } from "@/__tests__/test-utils";
import { Authorized } from "@/components/authorized";
import type { Session, SessionUser } from "@/lib/auth-client";
import { sanitizeRedirectPath } from "@/modules/auth/helpers";
import { sessionQueryOptions } from "@/query/session-query";

const epoch = new Date("2026-01-01T00:00:00.000Z");

const makeUser = (overrides: Partial<SessionUser>): SessionUser => ({
  createdAt: epoch,
  deactivatedAt: null,
  deactivatedBy: null,
  deactivatedReason: null,
  email: "user@example.com",
  emailVerified: true,
  failedLoginAttempts: 0,
  id: "usr_1",
  image: null,
  lockedUntil: null,
  name: "Test User",
  roleSlugs: ["user"],
  status: "active",
  twoFactorEnabled: false,
  updatedAt: epoch,
  ...overrides,
});

const createSessionQueryClient = (user: SessionUser | null) => {
  const client = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        staleTime: Number.POSITIVE_INFINITY,
      },
    },
  });

  const session: Session | null = user
    ? {
        session: {
          createdAt: epoch,
          expiresAt: epoch,
          id: "ses_1",
          ipAddress: null,
          platform: "web",
          token: "tok_1",
          updatedAt: epoch,
          userAgent: null,
          userId: user.id,
        },
        user,
      }
    : null;

  client.setQueryData(sessionQueryOptions.queryKey, session);

  return client;
};

describe(Authorized, () => {
  it("renders untargeted actions based on the signed-in user's roles", () => {
    const queryClient = createSessionQueryClient(
      makeUser({ id: "usr_user", roleSlugs: ["user"] })
    );

    render(
      <>
        <Authorized permission="role:list">
          <div>Roles allowed</div>
        </Authorized>
        <Authorized
          fallback={<div>Create denied</div>}
          permission="user:create"
        >
          <div>Should not render</div>
        </Authorized>
      </>,
      { queryClient }
    );

    expect(screen.getByText("Roles allowed")).toBeInTheDocument();
    expect(screen.getByText("Create denied")).toBeInTheDocument();
    expect(screen.queryByText("Should not render")).not.toBeInTheDocument();
  });

  it("enforces target-aware ownership and self-target denies locally", () => {
    const queryClient = createSessionQueryClient(
      makeUser({ id: "usr_admin", roleSlugs: ["admin"] })
    );

    render(
      <>
        <Authorized permission="user:deactivate" target={{ id: "usr_other" }}>
          <div>Deactivate other</div>
        </Authorized>
        <Authorized
          fallback={<div>Self deactivate blocked</div>}
          permission="user:deactivate"
          target={{ id: "usr_admin" }}
        >
          <div>Should not render self</div>
        </Authorized>
      </>,
      { queryClient }
    );

    expect(screen.getByText("Deactivate other")).toBeInTheDocument();
    expect(screen.getByText("Self deactivate blocked")).toBeInTheDocument();
    expect(
      screen.queryByText("Should not render self")
    ).not.toBeInTheDocument();
  });

  it("fails closed when user is inactive or signed out", () => {
    const queryClient = createSessionQueryClient(
      makeUser({
        id: "usr_inactive",
        roleSlugs: ["admin"],
        status: "inactive",
      })
    );

    render(
      <Authorized fallback={<div>Inactive denied</div>} permission="user:list">
        <div>Hidden</div>
      </Authorized>,
      { queryClient }
    );

    expect(screen.getByText("Inactive denied")).toBeInTheDocument();
    expect(screen.queryByText("Hidden")).not.toBeInTheDocument();
  });
});

describe(sanitizeRedirectPath, () => {
  it("allows safe relative app paths including query strings", () => {
    expect(sanitizeRedirectPath("/users?page=2&status=active")).toBe(
      "/users?page=2&status=active"
    );
    expect(sanitizeRedirectPath("/audit-logs")).toBe("/audit-logs");
  });

  it("rejects protocol-relative and external redirect URLs", () => {
    expect(sanitizeRedirectPath("https://evil.example/phish")).toBe(
      "/dashboard"
    );
    expect(sanitizeRedirectPath("//evil.example")).toBe("/dashboard");
    expect(sanitizeRedirectPath(String.raw`/\evil.example`)).toBe("/dashboard");
  });

  it("rejects auth-loop and missing redirect URLs", () => {
    expect(sanitizeRedirectPath("/login?redirect=/users")).toBe("/dashboard");
    expect(sanitizeRedirectPath("/signup")).toBe("/dashboard");
    expect(sanitizeRedirectPath(undefined)).toBe("/dashboard");
  });
});
