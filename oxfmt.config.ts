import { defineConfig } from "oxfmt";
import ultracite from "ultracite/oxfmt";

const projectIgnores = [
  "agent-ref/**",
  ".agents/**",
  ".claude/**",
  ".codex/**",
  ".continue/**",
  ".cursor/**",
  ".gemini/**",
  ".opencode/**",
  ".pi/**",
  ".roo/**",
  ".vscode/**",
  ".windsurf/**",
  "**/api.gen/**",
  "**/openapi.cache.json",
  "packages/db/src/migrations/**",
];

export default defineConfig({
  ...ultracite,
  ignorePatterns: [...(ultracite.ignorePatterns ?? []), ...projectIgnores],
});
