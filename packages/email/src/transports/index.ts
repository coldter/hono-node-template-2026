import type { EmailConfig } from "../lib/config";
import { ConsoleTransport } from "./console";
import { NodemailerTransport } from "./nodemailer";
import type { CreateNodemailerTransporter } from "./nodemailer";
import type { EmailTransport } from "./types";

export type {
  CreateNodemailerTransporter,
  MailTransporter,
} from "./nodemailer";

export type { EmailTransport, SendEmailResult } from "./types";

export const createTransport = (
  config: EmailConfig,
  createTransporter?: CreateNodemailerTransporter
): EmailTransport => {
  const isProd = process.env.NODE_ENV === "production";

  if (config.provider === "console") {
    if (isProd) {
      throw new Error(
        'EMAIL_PROVIDER="console" is not allowed in production. Set SMTP_HOST, SMTP_USER and SMTP_PASS, and set EMAIL_PROVIDER="nodemailer" (or leave it unset).'
      );
    }

    return new ConsoleTransport();
  }

  const hasSmtpConfig = Boolean(config.smtp?.host);
  const usesNodemailer =
    config.provider === undefined || config.provider === "nodemailer";

  if (hasSmtpConfig && usesNodemailer && config.smtp) {
    return new NodemailerTransport(config.smtp, createTransporter);
  }

  if (isProd) {
    throw new Error(
      'No email transport is configured. Set SMTP_HOST, SMTP_USER and SMTP_PASS, and set EMAIL_PROVIDER="nodemailer" (or leave it unset).'
    );
  }

  console.warn(
    "[warn] No valid email transport configuration found. Falling back to ConsoleTransport."
  );

  return new ConsoleTransport();
};
