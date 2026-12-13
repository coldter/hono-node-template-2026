import path from "node:path";

import { defineConfig } from "orval";

const __dirname = import.meta.dirname;

export const OPENAPI_INPUT_PATH = path.resolve(
  __dirname,
  "../server/openapi.cache.json"
);
export const OPENAPI_OUTPUT_DIR = path.resolve(__dirname, "./src/api.gen");

export default defineConfig({
  api: {
    input: {
      target: OPENAPI_INPUT_PATH,
    },
    output: {
      clean: true,
      client: "react-query",
      httpClient: "fetch",
      mode: "tags",
      override: {
        enumGenerationType: "union",
        fetch: {
          forceSuccessResponse: true,
          includeHttpResponseReturnType: false,
        },
        mutator: {
          name: "customFetch",
          path: "./src/lib/api-mutator.ts",
        },
        query: {
          signal: true,
        },
      },
      target: path.resolve(OPENAPI_OUTPUT_DIR, "./api.ts"),
      urlEncodeParameters: true,
    },
  },
});
