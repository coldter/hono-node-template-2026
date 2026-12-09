import type { KnipConfig } from "knip";

const config: KnipConfig = {
  ignore: [".agents/**"],
  workspaces: {
    "apps/web": {
      ignore: ["src/api.gen/**"],
    },
    "packages/email": {
      ignoreDependencies: ["@react-email/ui"],
    },
  },
};

export default config;
