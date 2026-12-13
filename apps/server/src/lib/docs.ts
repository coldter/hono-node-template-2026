import fs from "node:fs/promises";
import { styleText } from "node:util";

import type { OpenAPIHono } from "@hono/zod-openapi";
import { Scalar } from "@scalar/hono-api-reference";

import { env } from "@/env";
import type { Env } from "@/lib/context";
import { logger } from "@/lib/logger";
import { auth } from "@/modules/auth/instance";

const DOCS_REGEX = /\/docs\/?$/u;
const DOCS_AUTH_REGEX = /\/docs\/auth\/?$/u;

const openApiConfig = {
  info: {
    description: "API documentation for the application",
    title: "Api Reference",
    version: "v1",
  },
  openapi: "3.1.0" as const,
  servers: [{ url: env.SERVER_URL }],
};

export const docs = async (
  app: OpenAPIHono<Env>,
  enable: boolean,
  skipScalar = false
) => {
  if (!(enable || skipScalar)) {
    return;
  }

  const registry = app.openAPIRegistry;

  registry.registerComponent("securitySchemes", "cookieAuth", {
    description:
      "Authentication cookie. Copy the cookie from your network tab and paste it here. If you don't have it, you need to sign in or sign up first.",
    in: "cookie",
    name: "session_token_v1",
    type: "apiKey",
  });

  app.doc31("/openapi.json", openApiConfig);

  if (env.NODE_ENV !== "production" || skipScalar) {
    const openApiDoc = app.getOpenAPI31Document(openApiConfig);
    const serialized = JSON.stringify(openApiDoc, null, 2);
    const cachePath = "./openapi.cache.json";
    const tmpPath = "./openapi.cache.json.tmp";
    let existing: string | null = null;

    try {
      existing = await fs.readFile(cachePath, "utf-8");
    } catch {
      // Cache does not exist yet.
    }

    if (existing !== serialized) {
      await fs.writeFile(tmpPath, serialized);
      await fs.rename(tmpPath, cachePath);
      logger.info(
        `${styleText(["greenBright", "bold"], "\u2714")} OpenAPI document written to ${cachePath}`
      );
    }
  }

  if (skipScalar) {
    return;
  }

  const basePath = env.BASE_PATH || "";
  const openApiUrl = `${basePath}/openapi.json`;
  let cachedAuthSchema: ReturnType<
    typeof auth.api.generateOpenAPISchema
  > | null = null;

  app.get(
    "/docs",
    Scalar<Env>((c) => ({
      servers: [
        {
          description: "Current",
          url: c.req.url.replace(DOCS_REGEX, ""),
        },
        {
          description: "Localhost",
          url: `http://localhost:${env.PORT}${basePath}`,
        },
      ],
      theme: "deepSpace",
      url: openApiUrl,
    }))
  );

  app.get(
    "/docs/auth",
    Scalar<Env>(async (c) => {
      cachedAuthSchema ??= auth.api.generateOpenAPISchema();
      const authSchema = await cachedAuthSchema;

      return {
        content: authSchema,
        servers: [
          {
            description: "Current",
            url: c.req.url.replace(DOCS_AUTH_REGEX, "/api/auth"),
          },
          {
            description: "Localhost",
            url: `http://localhost:${env.PORT}${basePath}/api/auth`,
          },
        ],
        theme: "deepSpace",
      };
    })
  );
};
