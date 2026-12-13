import { exec } from "node:child_process";
import { createHash } from "node:crypto";
import fs, { readFileSync } from "node:fs";
import path from "node:path";
import { promisify } from "node:util";

import type { Plugin, ViteDevServer } from "vite";

import { OPENAPI_INPUT_PATH, OPENAPI_OUTPUT_DIR } from "../orval.config.ts";

const execAsync = promisify(exec);
const OPENAPI_DIR = path.dirname(OPENAPI_INPUT_PATH);
const OPENAPI_FILE = path.basename(OPENAPI_INPUT_PATH);
const WEB_ROOT = path.resolve(import.meta.dirname, "..");

const hashFile = (): string => {
  if (!fs.existsSync(OPENAPI_INPUT_PATH)) {
    return "";
  }

  const content = readFileSync(OPENAPI_INPUT_PATH);

  return createHash("sha256").update(content).digest("hex");
};

export const watchBackendOpenApi = (): Plugin => {
  let viteServer: ViteDevServer | null = null;
  let previousHash = "";
  let watcher: fs.FSWatcher | null = null;
  let debounceTimer: NodeJS.Timeout | null = null;
  let isGenerating = false;
  let pendingRegenerate = false;

  const regenerateClient = async () => {
    if (isGenerating) {
      pendingRegenerate = true;

      return;
    }

    isGenerating = true;
    const chokidarWatcher = viteServer?.watcher;
    chokidarWatcher?.unwatch(OPENAPI_OUTPUT_DIR);

    try {
      const { stdout, stderr } = await execAsync("bun run generate-client", {
        cwd: WEB_ROOT,
      });
      console.info("[orval] Regenerated client:\n", stdout || stderr);
    } catch (error) {
      console.error("[orval] Error:", error);
    } finally {
      isGenerating = false;
      chokidarWatcher?.add(OPENAPI_OUTPUT_DIR);

      if (pendingRegenerate) {
        pendingRegenerate = false;
        void regenerateClient();
      } else {
        viteServer?.ws.send({ type: "full-reload" });
      }
    }
  };

  return {
    apply: "serve",

    buildStart() {
      if (!fs.existsSync(OPENAPI_DIR)) {
        return;
      }

      if (watcher) {
        watcher.close();
        watcher = null;
      }

      watcher = fs.watch(OPENAPI_DIR, (_eventType, filename) => {
        if (filename && filename !== OPENAPI_FILE) {
          return;
        }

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
            console.error("[orval] Failed to read or hash file:", error);
          }
        }, 100);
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
      previousHash = hashFile();
    },

    name: "watch-backend-openapi",
  };
};
