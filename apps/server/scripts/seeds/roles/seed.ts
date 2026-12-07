import { generatePrefixedCuid, ID_PREFIXES } from "@repo/db/ids";
import { hasAnyRole, insertRoleIfMissing } from "@repo/db/queries/roles";
import { SYSTEM_ROLES } from "@repo/shared/roles";
import chalk from "chalk";

import { db } from "@/db";

const systemRoles = [SYSTEM_ROLES.ADMIN, SYSTEM_ROLES.USER];

const isRolesSeeded = async (): Promise<boolean> => {
  const result = await hasAnyRole.run(db);

  return result.hasAny;
};

export const rolesSeed = async () => {
  console.info("Seeding system roles...");

  await Promise.all(
    systemRoles.map(async (role) => {
      const inserted = await insertRoleIfMissing.run(db, {
        description: role.description,
        id: generatePrefixedCuid(ID_PREFIXES.role),
        name: role.name,
        slug: role.slug,
      });

      if (!inserted) {
        console.info(
          `  Role ${chalk.cyan(role.slug)} already exists - skipping`
        );

        return;
      }

      console.info(`  Created role ${chalk.green(role.slug)}`);
    })
  );

  console.info(chalk.greenBright("System roles seeded successfully.\n"));
};

export const runRolesSeed = async () => {
  if (await isRolesSeeded()) {
    console.warn("Roles table is not empty - updating system roles only");
  }

  await rolesSeed();
};
