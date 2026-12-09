import { MYSQL_ER_DUP_ENTRY } from "@repo/db/client";
import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";

import { env } from "@/env";
import type { Env } from "@/lib/context";
import { logger } from "@/lib/logger";
import { getTraceIdFromContext } from "@/lib/otel-utils";

const errorCauseSchema = z.object({ code: z.string() });

const mysqlErrorSchema = z
  .object({
    code: z.string().optional(),
    errno: z.number().optional(),
    sqlMessage: z.string().optional(),
    sqlState: z.string().optional(),
  })
  .refine((val) => val.errno !== undefined || val.sqlState !== undefined);

type MysqlErrorInfo = z.infer<typeof mysqlErrorSchema>;

const extractMysqlError = (err: Error): MysqlErrorInfo | null => {
  const direct = mysqlErrorSchema.safeParse(err);

  if (direct.success) {
    return direct.data;
  }

  if (err.cause !== undefined) {
    const fromCause = mysqlErrorSchema.safeParse(err.cause);

    if (fromCause.success) {
      return fromCause.data;
    }
  }

  return null;
};

const defaultCodeByStatus = new Map([
  [400, "BAD_REQUEST"],
  [401, "UNAUTHORIZED"],
  [403, "FORBIDDEN"],
  [404, "NOT_FOUND"],
  [405, "METHOD_NOT_ALLOWED"],
  [409, "CONFLICT"],
  [429, "RATE_LIMITED"],
  [500, "INTERNAL_SERVER_ERROR"],
  [503, "SERVICE_UNAVAILABLE"],
]);

const errorResponse = (code: string, message: string) => ({
  error: { code, message },
});

const requestCorrelation = (c: Context<Env>) => ({
  request_id: c.get("requestId") ?? null,
  trace_id: getTraceIdFromContext(c),
});

const handleHttpException = (err: HTTPException, c: Context<Env>): Response => {
  if (err.status >= 500) {
    logger.error("HTTPException 500", {
      contentType: c.req.header("content-type") ?? null,
      message: err.message,
      method: c.req.method,
      path: c.req.path,
      status: err.status,
      ...requestCorrelation(c),
    });
  }

  const parsedCause = errorCauseSchema.safeParse(err.cause);
  const causeCode = parsedCause.success ? parsedCause.data.code : null;

  const errorCode =
    causeCode ??
    defaultCodeByStatus.get(err.status) ??
    (err.status >= 500 ? "INTERNAL_SERVER_ERROR" : "REQUEST_FAILED");

  const responseMessage =
    env.NODE_ENV === "production" && err.status === 500
      ? "internal server error"
      : err.message;

  return c.json(errorResponse(errorCode, responseMessage), {
    status: err.status,
  });
};

const handleDatabaseError = (
  dbError: MysqlErrorInfo,
  c: Context<Env>
): Response | null => {
  logger.error("DatabaseError", { error: dbError, ...requestCorrelation(c) });

  if (dbError.errno === MYSQL_ER_DUP_ENTRY || dbError.code === "ER_DUP_ENTRY") {
    const message =
      env.NODE_ENV === "production"
        ? "Duplicate value exists"
        : dbError.sqlMessage || "Duplicate value exists";

    return c.json(errorResponse("UNIQUE_VIOLATION", message), {
      status: 409,
    });
  }

  return null;
};

export const handleError = (err: Error, c: Context<Env>): Response => {
  if (err instanceof HTTPException) {
    return handleHttpException(err, c);
  }

  const dbError = extractMysqlError(err);

  if (dbError) {
    const response = handleDatabaseError(dbError, c);

    if (response) {
      return response;
    }
  }

  if (err.name === "UserNotFoundError") {
    return c.json(errorResponse("NOT_FOUND", "User not found"), {
      status: 404,
    });
  }

  logger.error("unhandled exception", {
    cause: err.cause,
    constructor: err.constructor.name,
    message: err.message,
    name: err.name,
    stack: err.stack,
    ...requestCorrelation(c),
  });

  return c.json(
    errorResponse(
      "INTERNAL_SERVER_ERROR",
      env.NODE_ENV === "production"
        ? "internal server error"
        : (err.message ?? "something unexpected happened")
    ),
    { status: 500 }
  );
};
