import { render } from "@react-email/render";
import { describe, expect, it } from "vitest";

import { NotificationEmail } from "../templates/notification";
import { TwoFactorOtpEmail } from "../templates/two-factor-otp";
import { VerificationOtpEmail } from "../templates/verification-otp";
import { WelcomeEmail } from "../templates/welcome";

describe("Email templates", () => {
  it("NotificationEmail renders the action button when actionUrl is set", async () => {
    const withAction = await render(
      <NotificationEmail
        actionLabel="View Invitation"
        actionUrl="https://example.com/shares/123"
        body="John wants to share a card ending in 4242 with you."
        subject="Card share invitation"
      />
    );

    expect(withAction).toContain("Card share invitation");
    expect(withAction).toContain(
      "John wants to share a card ending in 4242 with you."
    );
    expect(withAction).toContain("https://example.com/shares/123");
    expect(withAction).toContain("View Invitation");
  });

  it("NotificationEmail omits the action button when actionUrl is unset", async () => {
    const withoutAction = await render(
      <NotificationEmail
        body="Just letting you know your statement is ready."
        subject="Statement ready"
      />
    );

    expect(withoutAction).toContain("Statement ready");
    expect(withoutAction).toContain(
      "Just letting you know your statement is ready."
    );
    expect(withoutAction).not.toContain("View Details");
  });

  it("TwoFactorOtpEmail renders the code and device metadata when present", async () => {
    const withMetadata = await render(
      <TwoFactorOtpEmail
        expiresIn="3 minutes"
        ipAddress="192.168.1.1"
        otp="123456"
        userAgent="Chrome on macOS"
        userName="Ada"
      />
    );

    expect(withMetadata).toContain(">123456<");
    expect(withMetadata).toContain("Ada");
    expect(withMetadata).toContain("192.168.1.1");
    expect(withMetadata).toContain("Chrome on macOS");
    expect(withMetadata).toContain("Sign-in attempt details");
  });

  it("TwoFactorOtpEmail omits the device metadata when absent", async () => {
    const withoutMetadata = await render(
      <TwoFactorOtpEmail expiresIn="3 minutes" otp="654321" userName="Ada" />
    );

    expect(withoutMetadata).toContain(">654321<");
    expect(withoutMetadata).not.toContain("Sign-in attempt details");
  });

  it("VerificationOtpEmail renders the type-specific title and code", async () => {
    const html = await render(
      <VerificationOtpEmail
        expiresIn="10 minutes"
        otp="123456"
        type="email-verification"
        userName="Ada"
      />
    );

    expect(html).toContain("Verify Your Email");
    expect(html).toContain("Use the code below to verify your email address.");
    expect(html).toContain(">123456<");
    expect(html).not.toContain("123 Street Address");
  });

  it("WelcomeEmail renders greeting and login link", async () => {
    const html = await render(
      <WelcomeEmail loginUrl="https://app.example.com/login" userName="Ada" />
    );

    expect(html).toContain("Ada");
    expect(html).toContain("https://app.example.com/login");
  });
});
