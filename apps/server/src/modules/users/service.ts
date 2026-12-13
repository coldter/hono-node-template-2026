import { asStringArray, escapeLikePattern } from "@repo/db/client";
import { generatePrefixedCuid, ID_PREFIXES } from "@repo/db/ids";
import { deleteSessionsByUser } from "@repo/db/queries/auth";
import {
  activateUser,
  countUsers,
  createCredentialAccount,
  createUser,
  deactivateUser,
  getAccountSummaryById,
  getUserById,
  listUsers,
  unlockUser,
  updateUserName,
  updateUserRoles,
} from "@repo/db/queries/users";
import { AUDIT_EVENTS, TARGET_TYPES } from "@repo/shared/audit";
import type { AuditLogMetadata } from "@repo/shared/audit";
import {
  createSortValidator,
  getPaginationParams,
} from "@repo/shared/pagination";
import { HTTPException } from "hono/http-exception";

import { db, getAffectedRows, withTransaction } from "@/db";
import type { Executor } from "@/db";
import type { AuditContext } from "@/lib/audit-context";
import { auditLogService } from "@/modules/audit-logs/service";
import { hashPassword } from "@/modules/auth/helpers/argon2id";

import type {
  CreateUserInput,
  ListUsersQuery,
  UpdateUserInput,
  UpdateUserRolesInput,
  UserRecord,
} from "./types";

const toUserSort = createSortValidator([
  "createdAt",
  "email",
  "name",
  "status",
  "updatedAt",
]);

const throwTransitionError = async (
  tx: Executor,
  id: string,
  conflictMessage: string
): Promise<never> => {
  const existing = await getUserById.run(tx, { id });

  if (!existing) {
    throw new HTTPException(404, { message: "User not found" });
  }

  throw new HTTPException(409, { message: conflictMessage });
};

export const userService = {
  async activate(
    id: string,
    actorId: string,
    auditContext: AuditContext,
    executor: Executor = db
  ): Promise<void> {
    await withTransaction(executor, async (tx) => {
      await activateUser.run(tx, { id });

      if ((await getAffectedRows(tx)) === 0) {
        await throwTransitionError(tx, id, "User is not inactive");
      }

      await auditLogService.create(
        {
          actorId,
          actorType: "user",
          event: AUDIT_EVENTS.USER.ACTIVATED.event,
          ipAddress: auditContext.ipAddress,
          targetId: id,
          targetType: TARGET_TYPES.USER,
          userAgent: auditContext.userAgent,
        },
        tx
      );
    });
  },

  async create(
    input: CreateUserInput,
    actorId: string,
    auditContext: AuditContext,
    executor: Executor = db
  ): Promise<UserRecord> {
    const hashedPassword = await hashPassword(input.password);
    const email = input.email.trim().toLowerCase();

    return withTransaction(executor, async (tx) => {
      const id = generatePrefixedCuid(ID_PREFIXES.user);

      await createUser.run(tx, {
        email,
        email_verified: false,
        id,
        name: input.name,
        role_slugs: input.roleSlugs,
      });

      await createCredentialAccount.run(tx, {
        account_id: id,
        id: generatePrefixedCuid(ID_PREFIXES.account),
        password: hashedPassword,
        user_id: id,
      });

      await auditLogService.create(
        {
          actorId,
          actorType: "user",
          event: AUDIT_EVENTS.USER.CREATED.event,
          ipAddress: auditContext.ipAddress,
          metadata: {
            email,
            name: input.name,
            roleSlugs: input.roleSlugs,
          },
          targetId: id,
          targetType: TARGET_TYPES.USER,
          userAgent: auditContext.userAgent,
        },
        tx
      );

      const user = await getUserById.run(tx, { id });

      if (!user) {
        throw new HTTPException(404, { message: "User not found" });
      }

      return user;
    });
  },

  async deactivate(
    id: string,
    reason: string | null,
    actorId: string,
    auditContext: AuditContext,
    executor: Executor = db
  ): Promise<void> {
    await withTransaction(executor, async (tx) => {
      await deactivateUser.run(tx, {
        actor_id: actorId,
        id,
        reason,
      });

      if ((await getAffectedRows(tx)) === 0) {
        await throwTransitionError(
          tx,
          id,
          "Deleted users cannot be deactivated"
        );
      }

      await deleteSessionsByUser.run(tx, { user_id: id });

      await auditLogService.create(
        {
          actorId,
          actorType: "user",
          event: AUDIT_EVENTS.USER.DEACTIVATED.event,
          ipAddress: auditContext.ipAddress,
          metadata: { reason },
          targetId: id,
          targetType: TARGET_TYPES.USER,
          userAgent: auditContext.userAgent,
        },
        tx
      );
    });
  },

  async find(query: ListUsersQuery) {
    const { search, status, role } = query;
    const { perPage, offset, sort, order } = getPaginationParams(query);

    type CountFilters = Parameters<typeof countUsers.run>[1]["filters"];
    type ListFilters = Parameters<typeof listUsers.run>[1]["filters"];

    const filterBase: CountFilters = {};

    if (search) {
      filterBase.search = escapeLikePattern(search);
    }

    if (status) {
      filterBase.status = status;
    }

    if (role) {
      filterBase.role = role;
    }

    const listFilters: ListFilters = {
      ...filterBase,
      order,
    };

    const validatedSort = toUserSort(sort);

    if (validatedSort) {
      listFilters.sort = validatedSort;
    }

    const [data, countResult] = await Promise.all([
      listUsers.run(db, {
        filters: listFilters,
        limit: perPage,
        offset,
      }),
      countUsers.run(db, { filters: filterBase }),
    ]);

    return {
      data: data.map((row) => ({
        ...row,
        roleSlugs: asStringArray(row.roleSlugs),
      })),
      total: countResult.total,
    };
  },

  findAccountSummaryById(id: string) {
    return getAccountSummaryById.run(db, { id });
  },

  findById(id: string): Promise<UserRecord | null> {
    return getUserById.run(db, { id });
  },

  async unlock(
    id: string,
    actorId: string,
    auditContext: AuditContext,
    executor: Executor = db
  ): Promise<void> {
    await withTransaction(executor, async (tx) => {
      await unlockUser.run(tx, { id });

      if ((await getAffectedRows(tx)) === 0) {
        await throwTransitionError(tx, id, "User is not locked");
      }

      await auditLogService.create(
        {
          actorId,
          actorType: "user",
          event: AUDIT_EVENTS.USER.UNLOCKED.event,
          ipAddress: auditContext.ipAddress,
          targetId: id,
          targetType: TARGET_TYPES.USER,
          userAgent: auditContext.userAgent,
        },
        tx
      );
    });
  },

  update(
    id: string,
    input: UpdateUserInput,
    actorId: string,
    auditContext: AuditContext,
    executor: Executor = db
  ): Promise<UserRecord> {
    return withTransaction(executor, async (tx) => {
      const existing = await getUserById.run(tx, { id });

      if (!existing) {
        throw new HTTPException(404, { message: "User not found" });
      }

      await updateUserName.run(tx, {
        id,
        name: input.name ?? null,
      });

      const updatedUser = await getUserById.run(tx, { id });

      if (!updatedUser) {
        throw new HTTPException(404, { message: "User not found" });
      }

      if (input.name !== undefined && input.name !== existing.name) {
        await auditLogService.create(
          {
            actorId,
            actorType: "user",
            event: AUDIT_EVENTS.USER.UPDATED.event,
            ipAddress: auditContext.ipAddress,
            metadata: {
              changedFields: ["name"],
              changes: { name: { from: existing.name, to: input.name } },
            },
            targetId: id,
            targetType: TARGET_TYPES.USER,
            userAgent: auditContext.userAgent,
          },
          tx
        );
      }

      return updatedUser;
    });
  },

  updateRoles(
    id: string,
    input: UpdateUserRolesInput,
    actorId: string,
    auditContext: AuditContext,
    executor: Executor = db
  ): Promise<UserRecord> {
    return withTransaction(executor, async (tx) => {
      const existing = await getUserById.run(tx, { id });

      if (!existing) {
        throw new HTTPException(404, { message: "User not found" });
      }

      await updateUserRoles.run(tx, {
        id,
        role_slugs: input.roleSlugs,
      });

      const updatedUser = await getUserById.run(tx, { id });

      if (!updatedUser) {
        throw new HTTPException(404, { message: "User not found" });
      }

      const metadata: AuditLogMetadata = {
        changedFields: ["roleSlugs"],
        changes: {
          roleSlugs: {
            from: existing.roleSlugs,
            to: input.roleSlugs,
          },
        },
      };

      await auditLogService.create(
        {
          actorId,
          actorType: "user",
          event: AUDIT_EVENTS.ROLE.ASSIGNED.event,
          ipAddress: auditContext.ipAddress,
          metadata,
          targetId: id,
          targetType: TARGET_TYPES.USER,
          userAgent: auditContext.userAgent,
        },
        tx
      );

      return updatedUser;
    });
  },
};
