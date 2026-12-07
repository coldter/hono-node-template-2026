import type { KnipConfig } from "knip";

const config: KnipConfig = {
  ignore: [".agents/**", ".claude/**"],
  ignoreExportsUsedInFile: true,
  tags: ["-lintignore"],
  workspaces: {
    "apps/server": {
      entry: ["scripts/**/*.ts"],
      paths: {
        "@/*": ["./src/*"],
      },
      project: ["src/**/*.ts", "scripts/**/*.ts", "tests/**/*.ts", "*.ts"],
    },
    "apps/web": {
      entry: ["src/routes/**/*.tsx", "src/api-config.ts"],
      ignore: ["src/api.gen/**"],
      ignoreDependencies: ["react-grab", "tailwindcss", "tw-animate-css"],
      ignoreIssues: {
        "src/modules/ui/**": ["exports"],
      },
      paths: {
        "@/*": ["./src/*"],
      },
      project: ["src/**/*.{ts,tsx}", "*.{ts,tsx}"],
    },
    "packages/*": {
      project: ["**/*.{ts,tsx}"],
    },
    "packages/email": {
      ignoreDependencies: ["@react-email/ui"],
    },
  },
};

export default config;
