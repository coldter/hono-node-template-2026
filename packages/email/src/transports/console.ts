/* oxlint-disable no-console -- console transporter */
import type {
  EmailTransport,
  SendEmailOptions,
  SendEmailResult,
} from "./types";

const closeConsoleTransport = (): void => undefined;

const sendConsoleEmail = (
  options: SendEmailOptions
): Promise<SendEmailResult> => {
  console.log("---------------------------------------");
  console.log("[email/console] Email sent (Console Transport)");
  console.log(
    `To: ${Array.isArray(options.to) ? options.to.join(", ") : options.to}`
  );
  console.log(`Subject: ${options.subject}`);

  if (options.from) {
    console.log(`From: ${options.from.name} <${options.from.address}>`);
  }

  if (options.replyTo) {
    console.log(`Reply-To: ${options.replyTo}`);
  }

  if (options.cc) {
    console.log(
      `Cc: ${Array.isArray(options.cc) ? options.cc.join(", ") : options.cc}`
    );
  }

  if (options.bcc) {
    console.log(
      `Bcc: ${Array.isArray(options.bcc) ? options.bcc.join(", ") : options.bcc}`
    );
  }

  console.log("Body (HTML):");
  console.log(options.html);

  if (options.text) {
    console.log("Body (Text):");
    console.log(options.text);
  }

  console.log("---------------------------------------");

  return Promise.resolve({
    messageId: `console-${crypto.randomUUID()}`,
    success: true,
  });
};

export class ConsoleTransport implements EmailTransport {
  close = closeConsoleTransport;

  send = sendConsoleEmail;
}
