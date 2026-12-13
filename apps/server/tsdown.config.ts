import reylo from "reylo/rolldown";
import { defineConfig } from "tsdown";

import packageJson from "./package.json" with { type: "json" };

const workspacePackages = Object.entries(packageJson.dependencies)
  .filter(([, version]) => version.startsWith("workspace:"))
  .map(
    ([name]) =>
      new RegExp(
        `^${name.replaceAll(/[.*+?^${}()|[\]\\]/gu, "\\$&")}(?:/|$)`,
        "u"
      )
  );

export default defineConfig({
  deps: {
    alwaysBundle: workspacePackages,
    onlyBundle: false,
  },
  entry: ["src/index.ts"],
  format: "esm",
  platform: "node",
  plugins: [reylo()],
});
