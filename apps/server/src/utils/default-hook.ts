import type { Hook } from "@hono/zod-openapi";
import { HTTPException } from "hono/http-exception";
import { ZodError } from "zod";

import type { Env } from "@/lib/context";

export const defaultHook: Hook<unknown, Env, "", unknown> = (result) => {
  if (!result.success && result.error instanceof ZodError) {
    const [firstIssue] = result.error.issues;
    const path = firstIssue?.path.length ? firstIssue.path.join(".") : "";
    const detail = firstIssue?.message ?? "Validation failed";
    const message = path ? `${path}: ${detail}` : detail;

    throw new HTTPException(400, {
      cause: result.error,
      message,
    });
  }
};
