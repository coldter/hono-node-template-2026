import { OpenAPIHono } from "@hono/zod-openapi";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const CORS_ORIGIN_REQUIRED_MESSAGE = /CORS_ORIGIN is required/iu;

describe("server bootstrap CORS guard", () => {
  beforeEach(() => {
    vi.stubEnv("BETTER_AUTH_SECRET", "test-secret");
    vi.stubEnv("DATABASE_URL", "postgres://localhost:5432/test");
    vi.stubEnv("REDIS_URL", "");
    vi.stubEnv("VAULT_MASTER_KEY", "0".repeat(64));
    vi.resetModules();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("should throw at module load without an origin and boot with one", async () => {
    vi.stubEnv("CORS_ORIGIN", "");

    await expect(import("@/server")).rejects.toThrow(
      CORS_ORIGIN_REQUIRED_MESSAGE
    );

    vi.resetModules();
    vi.stubEnv("CORS_ORIGIN", "https://allowed.example.com");

    const server = await import("@/server");

    expect(server.default).toBeInstanceOf(OpenAPIHono);
  });
});
