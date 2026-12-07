import reylo from "reylo/rolldown";
import { defineConfig } from "tsdown";

export default defineConfig({
  deps: {
    alwaysBundle: [/^@repo\//u],
    onlyBundle: false,
  },
  entry: ["src/index.ts"],
  format: "esm",
  platform: "node",
  plugins: [reylo()],
});
