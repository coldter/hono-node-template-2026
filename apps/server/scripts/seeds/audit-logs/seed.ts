import { styleText } from "node:util";

import { faker } from "@faker-js/faker";
import { toMysqlUtcDatetime } from "@repo/db/client";
import { generatePrefixedCuid, ID_PREFIXES } from "@repo/db/ids";
import {
  bulkCreateAuditLogs,
  hasAnyAuditLog,
} from "@repo/db/queries/audit-logs";
import { listAllUserIds } from "@repo/db/queries/users";
import { ACTOR_TYPE_VALUES, AUDIT_EVENT_KEYS } from "@repo/shared/audit";
import type { AuditEventKey, TargetType } from "@repo/shared/audit";
import type { Json } from "reylo";

import { db } from "@/db";
import { env } from "@/env";

const SEED_COUNT = 200;

faker.seed(42);

const getTargetTypeForEvent = (event: AuditEventKey): TargetType | null => {
  if (event.startsWith("user.")) {
    return "user";
  }

  if (event.startsWith("role.")) {
    return "role";
  }

  if (event.startsWith("auth.session")) {
    return "session";
  }

  if (event.startsWith("auth.")) {
    return "user";
  }

  return null;
};

const generateMetadata = (
  event: AuditEventKey
): Record<string, Json> | null => {
  if (event === "user.updated") {
    return {
      changedFields: ["name", "email"],
      changes: {
        email: { from: faker.internet.email(), to: faker.internet.email() },
        name: { from: faker.person.fullName(), to: faker.person.fullName() },
      },
    };
  }

  if (event === "auth.login.failed") {
    return {
      attempts: faker.number.int({ max: 5, min: 1 }),
      reason: faker.helpers.arrayElement([
        "invalid_password",
        "account_locked",
        "invalid_email",
      ]),
    };
  }

  if (event === "role.assigned" || event === "role.unassigned") {
    return {
      role: faker.helpers.arrayElement([
        "admin",
        "user",
        "moderator",
        "viewer",
      ]),
    };
  }

  return null;
};

export const auditLogsSeed = async () => {
  if (env.NODE_ENV === "production") {
    console.error("Not allowed in production.");

    return;
  }

  const existing = await hasAnyAuditLog.run(db);

  if (existing.hasAny) {
    console.warn("Audit logs table is not empty - skipping seed");

    return;
  }

  const existingUsers = await listAllUserIds.run(db);
  const userIds = existingUsers.map((u) => u.id);

  if (userIds.length === 0) {
    console.warn("No users found - run user seed first. Using null actor IDs.");
  }

  console.info(`Seeding ${SEED_COUNT} audit log entries...`);

  const entries = Array.from({ length: SEED_COUNT }, () => {
    const event = faker.helpers.arrayElement(AUDIT_EVENT_KEYS);
    const actorType = faker.helpers.arrayElement(ACTOR_TYPE_VALUES);
    const targetType = getTargetTypeForEvent(event);

    return {
      actorId:
        actorType === "user" && userIds.length > 0
          ? faker.helpers.arrayElement(userIds)
          : null,
      actorType,
      createdAt: toMysqlUtcDatetime(faker.date.recent({ days: 30 })),
      event,
      id: generatePrefixedCuid(ID_PREFIXES.auditLog),
      ipAddress: faker.internet.ipv4(),
      metadata: generateMetadata(event),
      targetId: targetType ? faker.string.uuid() : null,
      targetType,
      userAgent: faker.internet.userAgent(),
    };
  });

  entries.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));

  await bulkCreateAuditLogs.run(db, { rows: entries });

  console.info(
    `\n${styleText(["greenBright", "bold"], String(SEED_COUNT))} audit log entries created.`
  );
  console.info(
    `  Events: ${styleText("cyan", String(AUDIT_EVENT_KEYS.length))} types`
  );
  console.info(`  Date range: ${styleText("cyan", "Last 30 days")}`);
  console.info(`  Seed: ${styleText("cyan", "42")} (reproducible)\n`);
};
