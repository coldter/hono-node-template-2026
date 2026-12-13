import type { KnipConfig } from "knip";

const config: KnipConfig = {
  ignoreIssues: {
    "apps/web/src/modules/ui/**": ["exports", "types"],
  },
  workspaces: {
    "apps/web": {
      ignore: ["src/api.gen/**"],
    },
  },
};

export default config;
