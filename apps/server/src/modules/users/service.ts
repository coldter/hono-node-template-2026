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
import { HTTPException } from "hono/http-exception";

import { db, withTransaction } from "@/db";
import type { Executor } from "@/db";
import type { AuditContext } from "@/lib/audit-context";
import { AUDIT_EVENTS, TARGET_TYPES } from "@/modules/audit-logs/constants";
import { auditLogService } from "@/modules/audit-logs/service";
import type { AuditLogMetadata } from "@/modules/audit-logs/types";
import { hashPassword } from "@/modules/auth/helpers/argon2id";
import {
  createPaginatedResponse,
  getPaginationParams,
} from "@/utils/pagination";

import { USERS_SORT_COLUMNS } from "./constants";
import { UserNotFoundError } from "./errors";
import { createChangeMetadata } from "./helpers";
import type {
  CreateUserInput,
  ListUsersQuery,
  UpdateUserInput,
  UpdateUserRolesInput,
  UserRecord,
} from "./types";

type UserSortColumn =
  (typeof USERS_SORT_COLUMNS)[keyof typeof USERS_SORT_COLUMNS];

const VALID_USER_SORTS = new Set<string>(Object.values(USERS_SORT_COLUMNS));

const toUserSort = (sort: string | undefined): UserSortColumn | undefined => {
  if (sort !== undefined && VALID_USER_SORTS.has(sort)) {
    // SAFETY: VALID_USER_SORTS contains exactly the union values of UserSortColumn.
    return sort as UserSortColumn;
  }

  return undefined;
};

export const userService = {
  async activate(
    id: string,
    actorId: string,
    auditContext: AuditContext,
    executor: Executor = db
  ): Promise<void> {
    await withTransaction(executor, async (tx) => {
      const updated = await activateUser.run(tx, { id });

      if (!updated) {
        throw new UserNotFoundError(id);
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
      const user = await createUser.run(tx, {
        email,
        email_verified: false,
        id: generatePrefixedCuid(ID_PREFIXES.user),
        name: input.name,
        role_slugs: input.roleSlugs,
      });

      await createCredentialAccount.run(tx, {
        account_id: user.id,
        id: generatePrefixedCuid(ID_PREFIXES.account),
        password: hashedPassword,
        user_id: user.id,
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
          targetId: user.id,
          targetType: TARGET_TYPES.USER,
          userAgent: auditContext.userAgent,
        },
        tx
      );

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
      const updated = await deactivateUser.run(tx, {
        actor_id: actorId,
        id,
        reason,
      });

      if (!updated) {
        throw new UserNotFoundError(id);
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
      filterBase.search = search;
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

    return createPaginatedResponse({
      data,
      query,
      total: countResult.total,
    });
  },

  findAccountSummaryById(id: string) {
    return getAccountSummaryById.run(db, { id });
  },

  findById(id: string): Promise<UserRecord | null> {
    return getUserById.run(db, { id });
  },

  findDetailById(id: string): Promise<UserRecord | null> {
    return getUserById.run(db, { id });
  },

  async unlock(
    id: string,
    actorId: string,
    auditContext: AuditContext,
    executor: Executor = db
  ): Promise<void> {
    await withTransaction(executor, async (tx) => {
      const updated = await unlockUser.run(tx, { id });

      if (!updated) {
        throw new UserNotFoundError(id);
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
        throw new UserNotFoundError(id);
      }

      const updatedUser = await updateUserName.run(tx, {
        id,
        name: input.name ?? null,
      });

      if (!updatedUser) {
        throw new UserNotFoundError(id);
      }

      const metadata = createChangeMetadata({ name: existing.name }, input, [
        "name",
      ]);

      if (metadata.changedFields && metadata.changedFields.length > 0) {
        await auditLogService.create(
          {
            actorId,
            actorType: "user",
            event: AUDIT_EVENTS.USER.UPDATED.event,
            ipAddress: auditContext.ipAddress,
            metadata,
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
    if (id === actorId) {
      throw new HTTPException(403, { message: "Forbidden" });
    }

    return withTransaction(executor, async (tx) => {
      const existing = await getUserById.run(tx, { id });

      if (!existing) {
        throw new UserNotFoundError(id);
      }

      const updatedUser = await updateUserRoles.run(tx, {
        id,
        role_slugs: input.roleSlugs,
      });

      if (!updatedUser) {
        throw new UserNotFoundError(id);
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
