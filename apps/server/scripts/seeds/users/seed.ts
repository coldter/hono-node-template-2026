import { styleText } from "node:util";

import { generateIdForModel } from "@repo/db/ids";
import {
  createCredentialAccount,
  createUser,
  hasAnyUser,
} from "@repo/db/queries/users";
import { SYSTEM_ROLES } from "@repo/shared/roles";

import { db, withTransaction } from "@/db";
import { env } from "@/env";
import { hashPassword } from "@/modules/auth/helpers/argon2id";

import { defaultAdminUser } from "../fixtures";

export const userSeed = async () => {
  if (env.NODE_ENV === "production") {
    console.error("Not allowed in production.");

    return;
  }

  const existing = await hasAnyUser.run(db);

  if (existing.hasAny) {
    console.warn("Users table is not empty - skipping seed");

    return;
  }

  const userId = generateIdForModel("user");
  const hashedPassword = await hashPassword(defaultAdminUser.password);

  const user = await withTransaction(db, async (tx) => {
    const created = await createUser.run(tx, {
      email: defaultAdminUser.email,
      email_verified: true,
      id: userId,
      name: defaultAdminUser.name,
      role_slugs: [SYSTEM_ROLES.ADMIN.slug],
    });

    await createCredentialAccount.run(tx, {
      account_id: userId,
      id: generateIdForModel("account"),
      password: hashedPassword,
      user_id: userId,
    });

    return created;
  });

  console.info(
    `\nCreated admin user with email ${styleText(["greenBright", "bold"], user.email)} and password ${styleText(["greenBright", "bold"], defaultAdminUser.password)}.\n`
  );
  console.info(`  Role: ${styleText("cyan", SYSTEM_ROLES.ADMIN.slug)}`);
  console.info(`  Status: ${styleText("green", "active")}\n`);
};
