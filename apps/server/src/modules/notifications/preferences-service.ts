import { generatePrefixedCuid, ID_PREFIXES } from "@repo/db/ids";
import {
  listPreferencesByUser,
  upsertPreferences,
} from "@repo/db/queries/notifications";

import { db, withTransaction } from "@/db";
import type { Executor } from "@/db";

import type { PreferencesRecord, UpdatePreferencesInput } from "./types";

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
    return withTransaction(executor, async (tx) => {
      const rows: {
        id: string;
        userId: string;
        typePattern: string;
        emailEnabled: boolean;
        pushEnabled: boolean;
      }[] = [
        {
          emailEnabled: input.emailEnabled ?? true,
          id: generatePrefixedCuid(ID_PREFIXES.notificationPreference),
          pushEnabled: input.pushEnabled ?? true,
          typePattern: "*",
          userId,
        },
      ];

      if (input.typeOverrides) {
        for (const [typePattern, override] of Object.entries(
          input.typeOverrides
        )) {
          const channels = override.channels ?? [];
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
