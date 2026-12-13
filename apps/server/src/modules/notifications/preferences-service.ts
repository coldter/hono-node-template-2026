import { generatePrefixedCuid, ID_PREFIXES } from "@repo/db/ids";
import {
  deletePreferenceOverridesByUser,
  listPreferencesByUser,
  upsertPreferences,
} from "@repo/db/queries/notifications";
import { HTTPException } from "hono/http-exception";

import { db, withTransaction } from "@/db";
import type { Executor } from "@/db";

import type { PreferencesRecord, UpdatePreferencesInput } from "./types";

const RESERVED_OVERRIDE_KEYS = new Set(["*", "global"]);

export const notificationPreferencesService = {
  async ensureDefaultPreferences(
    userId: string,
    executor: Executor = db
  ): Promise<PreferencesRecord[]> {
    const existing = await notificationPreferencesService.getPreferences(
      userId,
      executor
    );

    if (existing.length === 0) {
      return notificationPreferencesService.updatePreferences(
        userId,
        {
          emailEnabled: true,
          pushEnabled: true,
        },
        executor
      );
    }

    return existing;
  },

  getPreferences(
    userId: string,
    executor: Executor = db
  ): Promise<PreferencesRecord[]> {
    return listPreferencesByUser.run(executor, { user_id: userId });
  },

  updatePreferences(
    userId: string,
    input: UpdatePreferencesInput,
    executor: Executor = db
  ): Promise<PreferencesRecord[]> {
    if (input.typeOverrides) {
      for (const key of Object.keys(input.typeOverrides)) {
        if (RESERVED_OVERRIDE_KEYS.has(key)) {
          throw new HTTPException(400, {
            message: `Invalid type override key "${key}". Use top-level emailEnabled/pushEnabled for global preferences.`,
          });
        }
      }
    }

    return withTransaction(executor, async (tx) => {
      const existing = await listPreferencesByUser.run(tx, { user_id: userId });
      const currentGlobal = existing.find(
        (pref) => pref.typePattern === "*" || pref.typePattern === "global"
      );

      const rows: {
        id: string;
        userId: string;
        typePattern: string;
        emailEnabled: boolean;
        pushEnabled: boolean;
      }[] = [
        {
          emailEnabled:
            input.emailEnabled ?? currentGlobal?.emailEnabled ?? true,
          id: generatePrefixedCuid(ID_PREFIXES.notificationPreference),
          pushEnabled: input.pushEnabled ?? currentGlobal?.pushEnabled ?? true,
          typePattern: "*",
          userId,
        },
      ];

      if (input.typeOverrides !== undefined) {
        await deletePreferenceOverridesByUser.run(tx, { user_id: userId });

        for (const [typePattern, override] of Object.entries(
          input.typeOverrides
        )) {
          if (override.enabled === false) {
            rows.push({
              emailEnabled: false,
              id: generatePrefixedCuid(ID_PREFIXES.notificationPreference),
              pushEnabled: false,
              typePattern,
              userId,
            });
            continue;
          }

          const channels = override.channels ?? ["email", "push"];
          rows.push({
            emailEnabled: channels.includes("email"),
            id: generatePrefixedCuid(ID_PREFIXES.notificationPreference),
            pushEnabled: channels.includes("push"),
            typePattern,
            userId,
          });
        }
      }

      await upsertPreferences.run(tx, { rows });

      return listPreferencesByUser.run(tx, { user_id: userId });
    });
  },
};
