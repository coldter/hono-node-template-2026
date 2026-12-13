import type { PushTokenRow } from "@repo/db/queries/notifications";
import { HTTPException } from "hono/http-exception";
import { beforeEach, describe, expect, it } from "vitest";

import type { Executor } from "@/db";
import { createNotificationPushTokenService } from "@/modules/notifications/push-token-service";
import type { PushTokenStore } from "@/modules/notifications/push-token-service";

const DIFFERENT_USER_MESSAGE = /different user/iu;

type UpdateCall = Parameters<PushTokenStore["update"]>[1];

type CreateCall = Parameters<PushTokenStore["create"]>[1];

const findResults: (PushTokenRow | null)[] = [];
const updateResults: (PushTokenRow | null)[] = [];
const createResults: PushTokenRow[] = [];
const updatePayloads: UpdateCall[] = [];
const createPayloads: CreateCall[] = [];

// SAFETY: test store ignores the executor argument; passing an empty placeholder avoids connecting to MySQL.
const dummyExecutor = Object.create(null) as Executor;

const store: PushTokenStore = {
  create: (_executor, params) => {
    createPayloads.push(params);
    const next = createResults.shift();

    if (!next) {
      throw new Error("createResults exhausted");
    }

    return Promise.resolve(next);
  },
  deactivate: () => Promise.resolve(false),
  deleteByToken: () => Promise.resolve(false),
  findByToken: () => {
    if (findResults.length === 0) {
      throw new Error("findResults exhausted");
    }

    return Promise.resolve(findResults.shift() ?? null);
  },
  listActive: () => Promise.resolve([]),
  update: (_executor, params) => {
    updatePayloads.push(params);

    if (updateResults.length === 0) {
      throw new Error("updateResults exhausted");
    }

    return Promise.resolve(updateResults.shift() ?? null);
  },
};

const service = createNotificationPushTokenService(store);

const makeRow = (overrides: Partial<PushTokenRow>): PushTokenRow => ({
  createdAt: "2026-01-01T00:00:00.000000Z",
  deviceId: null,
  deviceName: null,
  id: "ptk_row",
  isActive: true,
  lastUsedAt: null,
  platform: "ios",
  sessionId: "ses_1",
  token: "fcm-token-1",
  updatedAt: "2026-01-01T00:00:00.000000Z",
  userId: "usr_owner",
  ...overrides,
});

describe("notificationPushTokenService.registerPushToken", () => {
  beforeEach(() => {
    findResults.length = 0;
    updateResults.length = 0;
    createResults.length = 0;
    updatePayloads.length = 0;
    createPayloads.length = 0;
  });

  it("should reject a token registered to another user", async () => {
    findResults.push(
      makeRow({ id: "ptk_conflict", token: "shared-tok", userId: "usr_other" })
    );

    const conflict = await service
      .registerPushToken(
        "usr_caller",
        "ses_new",
        { platform: "ios", token: "shared-tok" },
        dummyExecutor
      )
      .catch((error) => error);

    expect(conflict).toBeInstanceOf(HTTPException);
    expect(conflict).toMatchObject({
      message: expect.stringMatching(DIFFERENT_USER_MESSAGE),
      status: 409,
    });
    expect(updatePayloads).toHaveLength(0);
    expect(createPayloads).toHaveLength(0);
  });

  it("should update a token already owned by the caller", async () => {
    const existing = makeRow({
      id: "ptk_existing",
      platform: "ios",
      sessionId: "ses_old",
      token: "same-tok",
      userId: "usr_caller",
    });

    findResults.push(existing);
    updateResults.push(
      makeRow({ ...existing, platform: "android", sessionId: "ses_new" })
    );

    const updated = await service.registerPushToken(
      "usr_caller",
      "ses_new",
      { platform: "android", token: "same-tok" },
      dummyExecutor
    );

    expect(updated).toMatchObject({
      id: "ptk_existing",
      platform: "android",
      sessionId: "ses_new",
    });
    expect(updatePayloads).toHaveLength(1);
    expect(updatePayloads[0]).toMatchObject({
      id: "ptk_existing",
      platform: "android",
      session_id: "ses_new",
      user_id: "usr_caller",
    });
    expect(createPayloads).toHaveLength(0);
  });

  it("should insert a token the caller has not registered yet", async () => {
    findResults.push(null);
    createResults.push(
      makeRow({
        id: "ptk_new",
        platform: "ios",
        sessionId: "ses_new",
        token: "brand-new-tok",
        userId: "usr_caller",
      })
    );

    const created = await service.registerPushToken(
      "usr_caller",
      "ses_new",
      { platform: "ios", token: "brand-new-tok" },
      dummyExecutor
    );

    expect(created).toMatchObject({
      id: "ptk_new",
      token: "brand-new-tok",
      userId: "usr_caller",
    });
    expect(createPayloads).toHaveLength(1);
    expect(createPayloads[0]).toMatchObject({
      device_id: null,
      device_name: null,
      platform: "ios",
      session_id: "ses_new",
      token: "brand-new-tok",
      user_id: "usr_caller",
    });
    expect(updatePayloads).toHaveLength(0);
  });
});
