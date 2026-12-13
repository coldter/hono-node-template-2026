import { exec } from "node:child_process";
import { createHash } from "node:crypto";
import fs, { readFileSync } from "node:fs";
import { promisify } from "node:util";

import type { UserConfig } from "@hey-api/openapi-ts";
import type { Plugin, ViteDevServer } from "vite";
import { z } from "zod";

import { openApiConfig } from "../openapi-ts.config.ts";

const execAsync = promisify(exec);

const stringPathSchema = z.string();
const objectPathSchema = z.object({ path: z.string() });

const getConfigPath = (
  config: UserConfig["input"] | UserConfig["output"]
): string => {
  const objectPath = objectPathSchema.safeParse(config);

  if (objectPath.success) {
    return objectPath.data.path;
  }

  const stringPath = stringPathSchema.safeParse(config);

  if (!stringPath.success) {
    throw new Error("Missing path in openapi-ts config");
  }

  return stringPath.data;
};

export const watchBackendOpenApi = (): Plugin => {
  let inputFilePath = "";
  let outputPath = "";
  let viteServer: ViteDevServer | null = null;

  const hashFile = (): string => {
    if (!fs.existsSync(inputFilePath)) {
      return "";
    }

    const content = readFileSync(inputFilePath);

    return createHash("sha256").update(content).digest("hex");
  };

  let previousHash = "";
  let watcher: fs.FSWatcher | null = null;
  let debounceTimer: NodeJS.Timeout | null = null;

  const regenerateClient = async () => {
    const chokidarWatcher = viteServer?.watcher;
    chokidarWatcher?.unwatch(outputPath);

    try {
      const { stdout, stderr } = await execAsync("bun run generate-client");
      console.info("[openapi-ts] Regenerated typings:\n", stdout || stderr);
    } catch (error) {
      console.error("[openapi-ts] Error:", error);
    } finally {
      chokidarWatcher?.add(outputPath);
      viteServer?.ws.send({ type: "full-reload" });
    }
  };

  return {
    apply: "serve",

    buildStart() {
      if (!(inputFilePath && outputPath) || !fs.existsSync(inputFilePath)) {
        return;
      }

      if (watcher) {
        watcher.close();
        watcher = null;
      }

      watcher = fs.watch(inputFilePath, (eventType) => {
        if (eventType === "change" || eventType === "rename") {
          if (debounceTimer) {
            clearTimeout(debounceTimer);
          }

          debounceTimer = setTimeout(() => {
            try {
              const newHash = hashFile();

              if (newHash && newHash !== previousHash) {
                previousHash = newHash;
                void regenerateClient();
              }
            } catch (error) {
              console.error("[openapi-ts] Failed to read or hash file:", error);
            }
          }, 100);
        }
      });
    },

    closeBundle() {
      if (debounceTimer) {
        clearTimeout(debounceTimer);
        debounceTimer = null;
      }

      if (watcher) {
        watcher.close();
        watcher = null;
      }
    },

    configureServer(server) {
      viteServer = server;
      inputFilePath = getConfigPath(openApiConfig.input);
      outputPath = getConfigPath(openApiConfig.output);
      previousHash = hashFile();
    },

    name: "watch-backend-openapi",
  };
};
