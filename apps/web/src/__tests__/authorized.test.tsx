import { afterEach, describe, expect, it } from "vitest";

import { render, screen } from "@/__tests__/test-utils";
import { Authorized } from "@/components/authorized";
import type { SessionUser } from "@/modules/auth";
import { useUserStore } from "@/store/user";

const epoch = new Date("2026-01-01T00:00:00.000Z");

const makeUser = (overrides: Partial<SessionUser>): SessionUser => ({
  createdAt: epoch,
  deactivatedAt: epoch,
  deactivatedBy: "",
  deactivatedReason: "",
  email: "user@example.com",
  emailVerified: true,
  failedLoginAttempts: 0,
  id: "usr_1",
  image: null,
  lockedUntil: epoch,
  name: "Test User",
  onboardingCompletedAt: epoch,
  roleSlugs: ["user"],
  status: "active",
  twoFactorEnabled: false,
  updatedAt: epoch,
  ...overrides,
});

describe(Authorized, () => {
  afterEach(() => {
    useUserStore.setState({ user: null });
  });

  it("renders untargeted actions based on the signed-in user's roles", () => {
    useUserStore.setState({
      user: makeUser({ id: "usr_user", roleSlugs: ["user"] }),
    });

    render(
      <>
        <Authorized action="list" resource="role">
          <div>Roles allowed</div>
        </Authorized>
        <Authorized
          action="create"
          fallback={<div>Create denied</div>}
          resource="user"
        >
          <div>Should not render</div>
        </Authorized>
      </>
    );

    expect(screen.getByText("Roles allowed")).toBeInTheDocument();
    expect(screen.getByText("Create denied")).toBeInTheDocument();
    expect(screen.queryByText("Should not render")).not.toBeInTheDocument();
  });

  it("enforces target-aware ownership and self-target denies locally", () => {
    useUserStore.setState({
      user: makeUser({ id: "usr_admin", roleSlugs: ["admin"] }),
    });

    render(
      <>
        <Authorized
          action="deactivate"
          resource="user"
          target={{ id: "usr_other" }}
        >
          <div>Deactivate other</div>
        </Authorized>
        <Authorized
          action="deactivate"
          fallback={<div>Self deactivate blocked</div>}
          resource="user"
          target={{ id: "usr_admin" }}
        >
          <div>Should not render self</div>
        </Authorized>
      </>
    );

    expect(screen.getByText("Deactivate other")).toBeInTheDocument();
    expect(screen.getByText("Self deactivate blocked")).toBeInTheDocument();
    expect(
      screen.queryByText("Should not render self")
    ).not.toBeInTheDocument();
  });

  it("fails closed when user is inactive or signed out", () => {
    useUserStore.setState({
      user: makeUser({
        id: "usr_inactive",
        roleSlugs: ["admin"],
        status: "inactive",
      }),
    });

    render(
      <Authorized
        action="list"
        fallback={<div>Inactive denied</div>}
        resource="user"
      >
        <div>Hidden</div>
      </Authorized>
    );

    expect(screen.getByText("Inactive denied")).toBeInTheDocument();
    expect(screen.queryByText("Hidden")).not.toBeInTheDocument();
  });
});
