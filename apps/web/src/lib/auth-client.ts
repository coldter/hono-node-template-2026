import {
  emailOTPClient,
  inferAdditionalFields,
  twoFactorClient,
} from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

const serverUrl = import.meta.env.VITE_SERVER_URL || "http://localhost:3000";
const { origin, pathname } = new URL(serverUrl);
const trimmedPath = pathname.replace(/\/+$/u, "");

export const authClient = createAuthClient({
  basePath: trimmedPath ? `${trimmedPath}/api/auth` : "/api/auth",
  baseURL: origin,
  fetchOptions: {
    retry: 0,
  },
  plugins: [
    emailOTPClient(),
    twoFactorClient(),
    inferAdditionalFields({
      session: {
        platform: { input: false, required: false, type: "string" },
      },
      user: {
        roleSlugs: { input: false, type: "string[]" },
        status: { input: false, type: "string" },
        twoFactorEnabled: { input: false, required: false, type: "boolean" },
      },
    }),
  ],
});

export type Session = typeof authClient.$Infer.Session;

export type SessionUser = Session["user"];
