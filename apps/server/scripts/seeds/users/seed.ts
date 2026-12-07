import { generateIdForModel } from "@repo/db/ids";
import { createCredentialAccount, createUser } from "@repo/db/queries/users";
import { SYSTEM_ROLES } from "@repo/shared/roles";
import chalk from "chalk";

import { db, withTransaction } from "@/db";
import { env } from "@/env";
import { hashPassword } from "@/modules/auth/helpers/argon2id";

import { defaultAdminUser } from "../fixtures";
import { isUserSeeded } from "../utils";

export const userSeed = async () => {
  if (env.NODE_ENV === "production") {
    console.error("Not allowed in production.");

    return;
  }

  if (await isUserSeeded()) {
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
    `\nCreated admin user with email ${chalk.greenBright.bold(user.email)} and password ${chalk.greenBright.bold(defaultAdminUser.password)}.\n`
  );
  console.info(`  Role: ${chalk.cyan(SYSTEM_ROLES.ADMIN.slug)}`);
  console.info(`  Status: ${chalk.green("active")}\n`);
};
