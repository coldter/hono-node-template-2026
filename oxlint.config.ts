import { defineConfig } from "oxlint";
import core from "ultracite/oxlint/core";
import react from "ultracite/oxlint/react";
import tanstack from "ultracite/oxlint/tanstack";
import vitest from "ultracite/oxlint/vitest";

const projectIgnores = [".vscode/**", "**/api.gen/**"];

export default defineConfig({
  extends: [core, react, vitest, tanstack],
  ignorePatterns: [...core.ignorePatterns, ...projectIgnores],
  rules: {
    "oxc/no-barrel-file": "off",
    "typescript/consistent-type-assertions": [
      "error",
      {
        assertionStyle: "as",
        objectLiteralTypeAssertions: "allow-as-parameter",
      },
    ],
    "typescript/no-explicit-any": "error",
  },
});
