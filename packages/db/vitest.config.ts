import reylo from "reylo/vite";
import { defineConfig } from "vitest/config";

export default defineConfig({
  cacheDir: "node_modules/.vitest",
  plugins: [reylo()],
  test: {
    include: ["src/**/*.test.ts"],
  },
});
