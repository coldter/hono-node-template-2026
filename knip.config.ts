import type { KnipConfig } from "knip";

const config: KnipConfig = {
  ignoreIssues: {
    "apps/web/src/modules/ui/**": ["exports"],
  },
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
