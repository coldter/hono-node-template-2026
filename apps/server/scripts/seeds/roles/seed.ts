import { styleText } from "node:util";

import { generatePrefixedCuid, ID_PREFIXES } from "@repo/db/ids";
import { insertRoleIfMissing } from "@repo/db/queries/roles";
import { SYSTEM_ROLES } from "@repo/shared/roles";

import { db } from "@/db";

const systemRoles = [SYSTEM_ROLES.ADMIN, SYSTEM_ROLES.USER];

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
          `  Role ${styleText("cyan", role.slug)} already exists - skipping`
        );

        return;
      }

      console.info(`  Created role ${styleText("green", role.slug)}`);
    })
  );

  console.info(styleText("greenBright", "System roles seeded successfully.\n"));
};
