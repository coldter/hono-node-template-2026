import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createEmailSender } from "../lib/send";
import type { SendEmailParams } from "../lib/send";
import { createTransport } from "../transports";
import type {
  CreateNodemailerTransporter,
  EmailTransport,
  MailTransporter,
  SendEmailResult,
} from "../transports";

interface DummyProps {
  name: string;
}

type EmailSender = <T>(
  params: SendEmailParams<T>
) => Promise<{ messageId?: string }>;

const DummyTemplate = ({ name }: DummyProps) =>
  createElement("div", null, `Hello ${name}`);

const createMessageTransporter = (messageId: string): MailTransporter => ({
  close: vi.fn<() => void>(),
  sendMail: vi
    .fn<MailTransporter["sendMail"]>()
    .mockResolvedValue({ messageId }),
});

const createFailingTransporter = (error: Error): MailTransporter => ({
  close: vi.fn<() => void>(),
  sendMail: vi.fn<MailTransporter["sendMail"]>().mockRejectedValue(error),
});

const createStubSender = (result: SendEmailResult) =>
  createEmailSender(() => ({
    close: vi.fn<() => void>(),
    send: vi.fn<EmailTransport["send"]>().mockResolvedValue(result),
  }));

const SMTP_DEFAULTS = {
  SMTP_HOST: "smtp.example.com",
  SMTP_PASS: "smtp-pass",
  SMTP_PORT: "587",
  SMTP_SECURE: "false",
  SMTP_USER: "smtp-user",
};

const setSmtpEnv = (overrides: Partial<typeof SMTP_DEFAULTS> = {}): void => {
  const values = { ...SMTP_DEFAULTS, ...overrides };

  for (const [key, value] of Object.entries(values)) {
    vi.stubEnv(key, value);
  }
};

const createTransporter = vi.fn<CreateNodemailerTransporter>();

let sender: EmailSender;

const sendDummy = (emailSender: EmailSender = sender) =>
  emailSender<DummyProps>({
    props: { name: "Ada" },
    subject: "Hello",
    template: DummyTemplate,
    to: "ada@example.com",
  });

const socketHandshakeError = (message: string, reason?: string): Error =>
  Object.assign(new Error(message), {
    code: "ESOCKET",
    command: "CONN",
    reason,
  });

const CONSOLE_MESSAGE_ID_PATTERN = /^console-/u;
const NO_EMAIL_TRANSPORT_PATTERN = /No email transport is configured/u;

const CONSOLE_PROVIDER_PATTERN =
  /EMAIL_PROVIDER="console" is not allowed in production/u;

const SMTP_PORT_PATTERN = /SMTP_PORT/u;
const SMTP_SECURE_PATTERN = /SMTP_SECURE/u;

describe("sendEmail", () => {
  beforeEach(() => {
    vi.unstubAllEnvs();
    vi.stubEnv("EMAIL_PROVIDER", undefined);
    createTransporter.mockReset();
    sender = createEmailSender((config) =>
      createTransport(config, createTransporter)
    );
    vi.spyOn(console, "log").mockReturnValue(undefined);
    vi.spyOn(console, "warn").mockReturnValue(undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it("falls back to the console transport outside production", async () => {
    vi.stubEnv("SMTP_HOST", undefined);

    const result = await sendDummy();

    expect(result.messageId).toMatch(CONSOLE_MESSAGE_ID_PATTERN);
    expect(createTransporter).not.toHaveBeenCalled();
  });

  it("returns the messageId and reuses the cached transport for unchanged SMTP settings", async () => {
    setSmtpEnv({ SMTP_PASS: "first-pass" });

    const transporter = createMessageTransporter("first-message-id");

    createTransporter.mockReturnValue(transporter);

    await expect(sendDummy()).resolves.toStrictEqual({
      messageId: "first-message-id",
    });
    await expect(sendDummy()).resolves.toStrictEqual({
      messageId: "first-message-id",
    });

    expect(createTransporter).toHaveBeenCalledOnce();
    expect(createTransporter.mock.calls[0]?.[0]).toMatchObject({
      requireTLS: false,
      tls: { minVersion: "TLSv1.2" },
    });
    expect(transporter.sendMail).toHaveBeenCalledTimes(2);
  });

  it("rebuilds the transport when the SMTP password rotates", async () => {
    setSmtpEnv({ SMTP_PASS: "first-pass" });

    const firstTransporter = createMessageTransporter("first-message-id");
    const secondTransporter = createMessageTransporter("second-message-id");

    createTransporter
      .mockReturnValueOnce(firstTransporter)
      .mockReturnValueOnce(secondTransporter);

    await expect(sendDummy()).resolves.toStrictEqual({
      messageId: "first-message-id",
    });

    vi.stubEnv("SMTP_PASS", "second-pass");

    await expect(sendDummy()).resolves.toStrictEqual({
      messageId: "second-message-id",
    });

    expect(createTransporter).toHaveBeenCalledTimes(2);
    expect(firstTransporter.close).toHaveBeenCalledOnce();
    expect(secondTransporter.close).not.toHaveBeenCalled();
  });

  it("propagates API errors and thrown delivery errors", async () => {
    const apiError = new Error("SMTP API rejected the message");

    const apiSender = createStubSender({ error: apiError, success: false });

    await expect(sendDummy(apiSender)).rejects.toBe(apiError);

    const silentSender = createStubSender({ success: false });

    await expect(sendDummy(silentSender)).rejects.toStrictEqual(
      new Error("Email delivery failed")
    );

    setSmtpEnv();
    createTransporter.mockReturnValue(
      createFailingTransporter(new Error("SMTP delivery failed"))
    );

    await expect(sendDummy()).rejects.toThrow("SMTP delivery failed");
  });

  it("requires a configured transport in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("SMTP_HOST", undefined);

    await expect(sendDummy()).rejects.toThrow(NO_EMAIL_TRANSPORT_PATTERN);

    vi.stubEnv("EMAIL_PROVIDER", "console");

    await expect(sendDummy()).rejects.toThrow(CONSOLE_PROVIDER_PATTERN);
  });

  it("validates SMTP settings in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("SMTP_HOST", undefined);
    vi.stubEnv("SMTP_PORT", "70000");

    await expect(sendDummy()).rejects.toThrow(SMTP_PORT_PATTERN);

    vi.stubEnv("SMTP_PORT", "not-a-port");

    await expect(sendDummy()).rejects.toThrow(SMTP_PORT_PATTERN);

    vi.stubEnv("SMTP_PORT", undefined);
    vi.stubEnv("SMTP_SECURE", "sometimes");

    await expect(sendDummy()).rejects.toThrow(SMTP_SECURE_PATTERN);

    setSmtpEnv();
    createTransporter.mockReturnValue(
      createMessageTransporter("prod-message-id")
    );

    await expect(sendDummy()).resolves.toStrictEqual({
      messageId: "prod-message-id",
    });
    expect(
      createTransporter.mock.calls.map(([options]) => ({
        requireTLS: options.requireTLS,
        secure: options.secure,
        tls: options.tls,
      }))
    ).toStrictEqual([
      { requireTLS: true, secure: false, tls: { minVersion: "TLSv1.2" } },
    ]);
  });

  it("upgrades an insecure transport on a TLS mismatch and keeps the upgraded one", async () => {
    setSmtpEnv({ SMTP_SECURE: "false" });

    const failingTransporter = createFailingTransporter(
      socketHandshakeError(
        "error:100000f7:SSL routines:OPENSSL_internal:WRONG_VERSION_NUMBER",
        "WRONG_VERSION_NUMBER"
      )
    );

    createTransporter
      .mockReturnValueOnce(failingTransporter)
      .mockReturnValueOnce(createMessageTransporter("upgraded-message-id"));

    await expect(sendDummy()).resolves.toStrictEqual({
      messageId: "upgraded-message-id",
    });
    expect(
      createTransporter.mock.calls.map(([options]) => ({
        requireTLS: options.requireTLS,
        secure: options.secure,
      }))
    ).toStrictEqual([
      { requireTLS: false, secure: false },
      { requireTLS: false, secure: true },
    ]);
    expect(failingTransporter.close).toHaveBeenCalledOnce();

    await expect(sendDummy()).resolves.toStrictEqual({
      messageId: "upgraded-message-id",
    });
    expect(
      createTransporter.mock.calls.map(([options]) => options.secure)
    ).toStrictEqual([false, true]);
  });

  it("never downgrades a secure transport on a TLS mismatch", async () => {
    setSmtpEnv({ SMTP_SECURE: "true" });
    createTransporter.mockReturnValue(
      createFailingTransporter(
        socketHandshakeError("wrong version number", "wrong version number")
      )
    );

    await expect(sendDummy()).rejects.toThrow("wrong version number");
    expect(createTransporter).toHaveBeenCalledOnce();
    expect(createTransporter.mock.calls[0]?.[0]).toMatchObject({
      secure: true,
    });
  });

  it("upgrades when only the socket reason reports a TLS mismatch", async () => {
    setSmtpEnv({ SMTP_SECURE: "false" });

    createTransporter
      .mockReturnValueOnce(
        createFailingTransporter(
          socketHandshakeError("TLS handshake failed", "wrong version number")
        )
      )
      .mockReturnValueOnce(createMessageTransporter("reason-only-message-id"));

    await expect(sendDummy()).resolves.toStrictEqual({
      messageId: "reason-only-message-id",
    });
    expect(createTransporter).toHaveBeenCalledTimes(2);
    expect(createTransporter.mock.calls[1]?.[0]).toMatchObject({
      secure: true,
    });
  });

  it("upgrades when only the socket message reports a TLS mismatch", async () => {
    setSmtpEnv({ SMTP_SECURE: "false" });

    createTransporter
      .mockReturnValueOnce(
        createFailingTransporter(socketHandshakeError("wrong version number"))
      )
      .mockReturnValueOnce(createMessageTransporter("message-only-message-id"));

    await expect(sendDummy()).resolves.toStrictEqual({
      messageId: "message-only-message-id",
    });
    expect(createTransporter).toHaveBeenCalledTimes(2);
    expect(createTransporter.mock.calls[1]?.[0]).toMatchObject({
      secure: true,
    });
  });

  it("uses ConsoleTransport silently when EMAIL_PROVIDER=console outside production", async () => {
    vi.stubEnv("EMAIL_PROVIDER", "console");
    vi.stubEnv("SMTP_HOST", undefined);

    const warnSpy = vi.mocked(console.warn);
    const result = await sendDummy();

    expect(result.messageId).toMatch(CONSOLE_MESSAGE_ID_PATTERN);
    expect(warnSpy).not.toHaveBeenCalled();
  });

  it("supports localhost EMAIL_FROM and unauthenticated Mailpit outside production", async () => {
    vi.stubEnv("EMAIL_PROVIDER", "nodemailer");
    vi.stubEnv("EMAIL_FROM", "noreply@localhost");
    vi.stubEnv("SMTP_HOST", "127.0.0.1");
    vi.stubEnv("SMTP_PORT", "1025");
    vi.stubEnv("SMTP_USER", "");
    vi.stubEnv("SMTP_PASS", "");

    const transporter = createMessageTransporter("mailpit-message-id");
    createTransporter.mockReturnValue(transporter);

    await expect(sendDummy()).resolves.toStrictEqual({
      messageId: "mailpit-message-id",
    });
    expect(createTransporter.mock.calls[0]?.[0]).toMatchObject({
      host: "127.0.0.1",
      port: 1025,
      secure: false,
    });
    expect(createTransporter.mock.calls[0]?.[0]?.auth).toBeUndefined();
  });
});
