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

export interface MailTransporter {
  close: () => void;
  sendMail: (options: MailOptions) => Promise<{ messageId?: string }>;
}

export type CreateNodemailerTransporter = (
  options: NodemailerOptions
) => MailTransporter;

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

export class NodemailerTransport implements EmailTransport {
  private readonly transporter: MailTransporter;

  constructor(
    config: NodemailerConfig,
    createTransporter: CreateNodemailerTransporter = createNodemailerTransporter
  ) {
    this.transporter = createTransporter(buildNodemailerOptions(config));
  }

  close(): void {
    this.transporter.close();
  }

  async send(options: SendEmailOptions): Promise<SendEmailResult> {
    try {
      const info = await this.transporter.sendMail({
        bcc: options.bcc,
        cc: options.cc,
        from: options.from,
        html: options.html,
        replyTo: options.replyTo,
        subject: options.subject,
        text: options.text,
        to: options.to,
      });

      return {
        messageId: info.messageId,
        success: true,
      };
    } catch (error) {
      return {
        error: error instanceof Error ? error : new Error(String(error)),
        success: false,
      };
    }
  }
}
