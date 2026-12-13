import { getBrandConfig } from "@repo/shared/brand";
import { z } from "zod";

const LOCALHOST_EMAIL_PATTERN = /^[^\s@]+@localhost$/iu;

const nonEmpty = (value: string | undefined): string | undefined => {
  const trimmed = value?.trim();

  return trimmed || undefined;
};

const parseBooleanString = (
  name: string,
  value: string | undefined
): boolean | undefined => {
  const trimmed = nonEmpty(value);

  if (!trimmed) {
    return;
  }

  const normalized = trimmed.toLowerCase();

  if (["true", "1", "yes", "on"].includes(normalized)) {
    return true;
  }

  if (["false", "0", "no", "off"].includes(normalized)) {
    return false;
  }

  throw new Error(
    `Invalid ${name}: "${value}". Expected one of true, false, 1, 0, yes, no, on, off.`
  );
};

const parseSmtpPort = (value: string | undefined): number | undefined => {
  const trimmed = nonEmpty(value);

  if (!trimmed) {
    return;
  }

  const parsed = Number(trimmed);

  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 65_535) {
    throw new Error(
      `Invalid SMTP_PORT: "${value}". Expected an integer between 1 and 65535.`
    );
  }

  return parsed;
};

const isValidFromAddress = (value: string, isProd: boolean): boolean => {
  if (z.email().safeParse(value).success) {
    return true;
  }

  return !isProd && LOCALHOST_EMAIL_PATTERN.test(value);
};

const createEmailConfigSchema = (defaultName: string, isProd: boolean) =>
  z.object({
    from: z.object({
      default: z
        .string()
        .refine((v) => isValidFromAddress(v, isProd), "Invalid email address")
        .default("noreply@example.com"),
      name: z.string().default(defaultName),
    }),
    provider: z.enum(["nodemailer", "console"]).optional(),
    smtp: z
      .object({
        auth: z
          .object({
            pass: z.string(),
            user: z.string(),
          })
          .optional(),
        host: z.string().min(1),
        port: z.coerce.number().default(587),
        secure: z.boolean().default(false),
      })
      .optional(),
  });

export type EmailConfig = z.infer<ReturnType<typeof createEmailConfigSchema>>;

export const getEmailConfig = (): EmailConfig => {
  const isProd = process.env.NODE_ENV === "production";
  const brand = getBrandConfig(process.env);
  const smtpPort = parseSmtpPort(process.env.SMTP_PORT);
  const secureFromEnv = parseBooleanString(
    "SMTP_SECURE",
    process.env.SMTP_SECURE
  );

  const smtpHost = nonEmpty(process.env.SMTP_HOST);
  const smtpUser = nonEmpty(process.env.SMTP_USER);
  const smtpPass = nonEmpty(process.env.SMTP_PASS);
  const isMailpitHost = smtpHost?.toLowerCase() === "mailpit";

  const usesSubmissionPortWithImplicitTls =
    smtpPort === 587 && secureFromEnv === true;

  const resolvedSecure =
    secureFromEnv ?? (smtpPort === undefined ? false : smtpPort === 465);

  if (isMailpitHost && resolvedSecure) {
    console.warn(
      "SMTP_SECURE=true is incompatible with Mailpit SMTP. Forcing secure=false."
    );
  }

  if (usesSubmissionPortWithImplicitTls) {
    console.warn(
      "SMTP_SECURE=true with SMTP_PORT=587 may fail for STARTTLS SMTP servers. Prefer SMTP_SECURE=false."
    );
  }

  const schema = createEmailConfigSchema(brand.appName, isProd);

  const parsed = schema.safeParse({
    from: {
      default: nonEmpty(process.env.EMAIL_FROM),
      name: nonEmpty(process.env.EMAIL_FROM_NAME),
    },
    provider: nonEmpty(process.env.EMAIL_PROVIDER),
    smtp: smtpHost
      ? {
          ...(smtpUser || smtpPass
            ? { auth: { pass: smtpPass ?? "", user: smtpUser ?? "" } }
            : {}),
          host: smtpHost,
          port: smtpPort,
          secure: isMailpitHost ? false : resolvedSecure,
        }
      : undefined,
  });

  if (!parsed.success) {
    if (isProd) {
      console.error(
        "[error] Invalid email environment variables:",
        z.treeifyError(parsed.error)
      );
      throw new Error("Invalid email configuration");
    }

    console.warn(
      "[warn] Invalid email configuration; falling back to ConsoleTransport:",
      z.treeifyError(parsed.error)
    );

    return schema.parse({
      from: {
        default: "noreply@example.com",
        name: `${brand.appName} (Dev)`,
      },
      provider: "console",
    });
  }

  return parsed.data;
};
