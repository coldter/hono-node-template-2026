import { createHash } from "node:crypto";

import { render, toPlainText } from "@react-email/render";
import type { ReactElement } from "react";

import { createTransport } from "../transports";
import type { EmailTransport } from "../transports";
import type { SendEmailOptions } from "../transports/types";
import { getEmailConfig } from "./config";
import type { EmailConfig } from "./config";

export interface SendEmailParams<T> {
  options?: Omit<SendEmailOptions, "to" | "subject" | "html" | "text" | "from">;
  props: T;
  subject: string;
  template: (props: T) => ReactElement;
  to: string | string[];
}

type CreateEmailTransport = (config: EmailConfig) => EmailTransport;

const transportKey = (config: EmailConfig): string => {
  if (config.provider === "console") {
    return "console";
  }

  if (config.smtp) {
    const passHash = config.smtp.auth?.pass
      ? createHash("sha256").update(config.smtp.auth.pass).digest("hex")
      : "";

    return `nodemailer:${config.smtp.host}:${config.smtp.port}:${String(config.smtp.secure)}:${config.smtp.auth?.user ?? ""}:${passHash}`;
  }

  return "fallback";
};

export interface EmailSender {
  <T>(params: SendEmailParams<T>): Promise<{ messageId?: string }>;
  close: () => void;
}

export const createEmailSender = (
  createEmailTransport: CreateEmailTransport = createTransport
): EmailSender => {
  let cachedTransport: EmailTransport | undefined;
  let cachedTransportKey: string | undefined;

  const getTransport = (config: EmailConfig): EmailTransport => {
    const key = transportKey(config);

    if (cachedTransport && cachedTransportKey === key) {
      return cachedTransport;
    }

    const transport = createEmailTransport(config);
    cachedTransport?.close();
    cachedTransport = transport;
    cachedTransportKey = key;

    return transport;
  };

  const sendEmail = async <T>(
    params: SendEmailParams<T>
  ): Promise<{ messageId?: string }> => {
    const config = getEmailConfig();
    const transport = getTransport(config);
    const reactElement = params.template(params.props);
    const html = await render(reactElement);
    const text = toPlainText(html);

    const result = await transport.send({
      ...params.options,
      from: {
        address: config.from.default,
        name: config.from.name,
      },
      html,
      subject: params.subject,
      text,
      to: params.to,
    });

    if (!result.success) {
      throw result.error ?? new Error("Email delivery failed");
    }

    return { messageId: result.messageId };
  };

  sendEmail.close = () => {
    cachedTransport?.close();
    cachedTransport = undefined;
    cachedTransportKey = undefined;
  };

  return sendEmail;
};

export const sendEmail = createEmailSender();

export const closeEmailTransport = (): void => {
  sendEmail.close();
};
