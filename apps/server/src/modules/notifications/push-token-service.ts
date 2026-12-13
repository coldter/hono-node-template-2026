import { generatePrefixedCuid, ID_PREFIXES } from "@repo/db/ids";
import {
  createPushToken,
  deactivatePushToken,
  deletePushTokenByToken,
  getPushTokenById,
  getPushTokenByToken,
  listActivePushTokens,
  updatePushToken,
} from "@repo/db/queries/notifications";
import type { PushTokenRow } from "@repo/db/queries/notifications";
import { HTTPException } from "hono/http-exception";

import { db, getAffectedRows, withTransaction } from "@/db";
import type { Executor } from "@/db";

import type { PushPlatform } from "./schema";

export interface RegisterPushTokenInput {
  deviceId?: string;
  deviceName?: string;
  platform: PushPlatform;
  token: string;
}

interface PushTokenStore {
  create: (
    executor: Executor,
    params: {
      id: string;
      user_id: string;
      session_id: string | null;
      token: string;
      platform: PushPlatform;
      device_id: string | null;
      device_name: string | null;
    }
  ) => Promise<PushTokenRow>;
  deactivate: (
    executor: Executor,
    params: { id: string; user_id: string }
  ) => Promise<boolean>;
  deleteByToken: (
    executor: Executor,
    params: { token: string }
  ) => Promise<boolean>;
  findByToken: (
    executor: Executor,
    params: { token: string }
  ) => Promise<PushTokenRow | null>;
  listActive: (
    executor: Executor,
    params: { user_id: string }
  ) => Promise<PushTokenRow[]>;
  update: (
    executor: Executor,
    params: {
      id: string;
      user_id: string;
      session_id: string | null;
      platform: PushPlatform;
      device_id: string | null;
      device_name: string | null;
    }
  ) => Promise<PushTokenRow | null>;
}

const defaultStore: PushTokenStore = {
  create: (executor, params) =>
    withTransaction(executor, async (tx) => {
      await createPushToken.run(tx, params);
      const created = await getPushTokenById.run(tx, { id: params.id });

      if (!created) {
        throw new Error(`Push token ${params.id} was not found after insert`);
      }

      return created;
    }),
  deactivate: (executor, params) =>
    withTransaction(executor, async (tx) => {
      await deactivatePushToken.run(tx, params);

      return (await getAffectedRows(tx)) > 0;
    }),
  deleteByToken: (executor, params) =>
    withTransaction(executor, async (tx) => {
      await deletePushTokenByToken.run(tx, params);

      return (await getAffectedRows(tx)) > 0;
    }),
  findByToken: (executor, params) => getPushTokenByToken.run(executor, params),
  listActive: (executor, params) => listActivePushTokens.run(executor, params),
  update: (executor, params) =>
    withTransaction(executor, async (tx) => {
      await updatePushToken.run(tx, params);

      if ((await getAffectedRows(tx)) === 0) {
        return null;
      }

      return getPushTokenById.run(tx, { id: params.id });
    }),
};

const createNotificationPushTokenService = (
  store: PushTokenStore = defaultStore
) => ({
  deactivatePushToken(
    tokenId: string,
    userId: string,
    executor: Executor = db
  ): Promise<boolean> {
    return store.deactivate(executor, {
      id: tokenId,
      user_id: userId,
    });
  },

  deletePushTokenByToken(
    token: string,
    executor: Executor = db
  ): Promise<boolean> {
    return store.deleteByToken(executor, { token });
  },

  listPushTokens(
    userId: string,
    executor: Executor = db
  ): Promise<PushTokenRow[]> {
    return store.listActive(executor, { user_id: userId });
  },

  async registerPushToken(
    userId: string,
    sessionId: string,
    input: RegisterPushTokenInput,
    executor: Executor = db
  ): Promise<PushTokenRow> {
    const existing = await store.findByToken(executor, { token: input.token });

    if (existing && existing.userId !== userId) {
      throw new HTTPException(409, {
        message: "Token already registered to a different user",
      });
    }

    if (existing) {
      const updated = await store.update(executor, {
        device_id: input.deviceId ?? null,
        device_name: input.deviceName ?? null,
        id: existing.id,
        platform: input.platform,
        session_id: sessionId,
        user_id: userId,
      });

      return updated ?? existing;
    }

    return store.create(executor, {
      device_id: input.deviceId ?? null,
      device_name: input.deviceName ?? null,
      id: generatePrefixedCuid(ID_PREFIXES.pushToken),
      platform: input.platform,
      session_id: sessionId,
      token: input.token,
      user_id: userId,
    });
  },
});

export const notificationPushTokenService =
  createNotificationPushTokenService();
