import { defineConfig } from "oxfmt";
import ultracite from "ultracite/oxfmt";

const projectIgnores = [
  ".agents/**",
  ".claude/**",
  ".vscode/**",
  "**/api.gen/**",
  "**/openapi.cache.json",
  "packages/db/reylo/**",
];

export default defineConfig({
  ...ultracite,
  ignorePatterns: [...(ultracite.ignorePatterns ?? []), ...projectIgnores],
});
