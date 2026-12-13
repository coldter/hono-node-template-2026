import { resolve4 } from "node:dns/promises";
import { isIP } from "node:net";
import type { ConnectionOptions } from "node:tls";

import { createTransport as createNodemailerTransport } from "nodemailer";

import type {
  EmailTransport,
  SendEmailOptions,
  SendEmailResult,
} from "./types";

interface NodemailerConfig {
  auth?: {
    pass: string;
    user: string;
  };
  host: string;
  port: number;
  secure?: boolean;
  tls?: ConnectionOptions;
}

interface NodemailerOptions {
  auth?: NodemailerConfig["auth"];
  host: string;
  port: number;
  requireTLS: boolean;
  secure?: boolean;
  tls: ConnectionOptions;
}

interface SocketError {
  address?: string;
  code?: string;
  command?: string;
  message: string;
  reason?: string;
}

const readOptionalString = (
  record: Record<string, unknown>,
  key: string
): string | undefined => {
  const value = record[key];

  return typeof value === "string" ? value : undefined;
};

const parseSocketError = (error: Error): SocketError => {
  const record = error as unknown as Record<string, unknown>;

  return {
    address: readOptionalString(record, "address"),
    code: readOptionalString(record, "code"),
    command: readOptionalString(record, "command"),
    message: error.message,
    reason: readOptionalString(record, "reason"),
  };
};

interface MailOptions {
  bcc: string | string[] | undefined;
  cc: string | string[] | undefined;
  from: { address: string; name: string } | undefined;
  html: string;
  replyTo: string | undefined;
  subject: string;
  text: string | undefined;
  to: string | string[];
}

const buildMailOptions = (options: SendEmailOptions): MailOptions => ({
  bcc: options.bcc,
  cc: options.cc,
  from: options.from,
  html: options.html,
  replyTo: options.replyTo,
  subject: options.subject,
  text: options.text,
  to: options.to,
});

export interface MailTransporter {
  close: () => void;
  sendMail: (options: MailOptions) => Promise<{ messageId?: string }>;
}

export type CreateNodemailerTransporter = (
  options: NodemailerOptions
) => MailTransporter;

const normalizeErrorText = (value: string | undefined): string =>
  value?.toLowerCase().replaceAll("_", " ") ?? "";

const isWrongTlsVersionError = (error: SocketError): boolean => {
  if (error.code !== "ESOCKET" || error.command !== "CONN") {
    return false;
  }

  const reason = normalizeErrorText(error.reason);
  const message = normalizeErrorText(error.message);

  return (
    reason.includes("wrong version number") ||
    message.includes("wrong version number")
  );
};

const isIpv6RouteError = (error: SocketError): boolean =>
  error.code === "ENETUNREACH" &&
  error.address !== undefined &&
  isIP(error.address) === 6;

const buildNodemailerOptions = (
  config: NodemailerConfig
): NodemailerOptions => ({
  ...config,
  requireTLS: process.env.NODE_ENV === "production" && config.secure !== true,
  tls: { minVersion: "TLSv1.2", ...config.tls },
});

const createNodemailerTransporter = (
  options: NodemailerOptions
): MailTransporter => createNodemailerTransport(options);

const closeTransporter = (
  transporter: MailTransporter,
  label: string
): void => {
  try {
    transporter.close();
  } catch (error) {
    console.warn(`Failed to close ${label}:`, error);
  }
};

export class NodemailerTransport implements EmailTransport {
  private config: NodemailerConfig;
  private readonly createTransporter: CreateNodemailerTransporter;
  private transporter: MailTransporter;
  private upgradeInFlight: Promise<MailTransporter | undefined> | null = null;

  constructor(
    config: NodemailerConfig,
    createTransporter: CreateNodemailerTransporter = createNodemailerTransporter
  ) {
    this.config = config;
    this.createTransporter = createTransporter;
    this.transporter = createTransporter(buildNodemailerOptions(config));
  }

  close(): void {
    this.transporter.close();
  }

  async send(options: SendEmailOptions): Promise<SendEmailResult> {
    const mailOptions = buildMailOptions(options);

    try {
      const info = await this.transporter.sendMail(mailOptions);

      return {
        messageId: info.messageId,
        success: true,
      };
    } catch (error) {
      const normalizedError =
        error instanceof Error ? error : new Error(String(error));

      const socketError = parseSocketError(normalizedError);

      if (isWrongTlsVersionError(socketError) && this.config.secure !== true) {
        const upgraded = await this.sendWithSecureUpgrade(mailOptions);

        if (upgraded) {
          return upgraded;
        }
      }

      if (isIpv6RouteError(socketError)) {
        const overIpv4 = await this.sendOverIpv4(mailOptions);

        if (overIpv4) {
          return overIpv4;
        }

        return {
          error: new Error(
            `${normalizedError.message}. SMTP connection failed over IPv6. Ensure the SMTP host has an A record reachable from this network, or set SMTP_HOST to an IPv4-reachable endpoint.`
          ),
          success: false,
        };
      }

      return {
        error: normalizedError,
        success: false,
      };
    }
  }

  private async sendWithSecureUpgrade(
    mailOptions: MailOptions
  ): Promise<SendEmailResult | undefined> {
    if (this.upgradeInFlight) {
      const upgraded = await this.upgradeInFlight;

      if (!upgraded) {
        return;
      }

      const info = await upgraded.sendMail(mailOptions);

      return { messageId: info.messageId, success: true };
    }

    const upgradedConfig: NodemailerConfig = { ...this.config, secure: true };

    const upgradedTransporter = this.createTransporter(
      buildNodemailerOptions(upgradedConfig)
    );

    const attempt = (async () => {
      try {
        const info = await upgradedTransporter.sendMail(mailOptions);
        const previousTransporter = this.transporter;
        this.transporter = upgradedTransporter;
        this.config = upgradedConfig;
        closeTransporter(previousTransporter, "previous SMTP transport");

        return { info, transporter: upgradedTransporter };
      } catch (error) {
        closeTransporter(upgradedTransporter, "temporary SMTP transport");
        console.warn(
          `SMTP retry with secure=true failed for ${this.config.host}:${this.config.port}:`,
          error
        );

        return null;
      }
    })();

    this.upgradeInFlight = attempt.then((res) => res?.transporter);

    try {
      const result = await attempt;

      if (!result) {
        return;
      }

      return { messageId: result.info.messageId, success: true };
    } finally {
      this.upgradeInFlight = null;
    }
  }

  private async sendOverIpv4(
    mailOptions: MailOptions
  ): Promise<SendEmailResult | undefined> {
    try {
      const [ipv4Host] = await resolve4(this.config.host);

      if (!ipv4Host) {
        return;
      }

      const ipv4Config: NodemailerConfig = {
        ...this.config,
        host: ipv4Host,
        tls: { ...this.config.tls, servername: this.config.host },
      };

      const ipv4Transporter = this.createTransporter(
        buildNodemailerOptions(ipv4Config)
      );

      try {
        const info = await ipv4Transporter.sendMail(mailOptions);
        const previousTransporter = this.transporter;
        this.transporter = ipv4Transporter;
        this.config = ipv4Config;
        closeTransporter(previousTransporter, "previous IPv6 SMTP transport");

        return {
          messageId: info.messageId,
          success: true,
        };
      } catch (error) {
        closeTransporter(ipv4Transporter, "temporary IPv4 SMTP transport");
        throw error;
      }
    } catch (error) {
      console.warn("SMTP IPv4 retry failed:", error);

      return undefined;
    }
  }
}
