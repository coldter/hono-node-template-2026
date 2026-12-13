import { asJsonObjectOrNull } from "@repo/db/client";
import {
  countNotificationsByUser,
  countUnreadPushNotifications,
  getNotificationByIdAndUser,
  listNotificationsByUser,
  markAllNotificationsRead,
  markNotificationRead,
} from "@repo/db/queries/notifications";
import {
  createPaginatedResponse,
  getPaginationParams,
} from "@repo/shared/pagination";

import { db, getAffectedRows, withTransaction } from "@/db";

import type { ListNotificationsQuery, NotificationRecord } from "./types";

export const notificationQueryService = {
  async findByIdAndUser(
    notificationId: string,
    userId: string
  ): Promise<NotificationRecord | null> {
    const row = await getNotificationByIdAndUser.run(db, {
      id: notificationId,
      user_id: userId,
    });

    return row ? { ...row, props: asJsonObjectOrNull(row.props) } : null;
  },

  async getUnreadCount(userId: string): Promise<number> {
    const result = await countUnreadPushNotifications.run(db, {
      user_id: userId,
    });

    return result.total;
  },

  async listByUser(userId: string, query: ListNotificationsQuery) {
    const { perPage, offset, order } = getPaginationParams(query);

    type CountFilters = Parameters<
      typeof countNotificationsByUser.run
    >[1]["filters"];

    type ListFilters = Parameters<
      typeof listNotificationsByUser.run
    >[1]["filters"];

    const filterBase: CountFilters = {};

    if (query.type) {
      filterBase.type = query.type;
    }

    if (query.status) {
      filterBase.status = query.status;
    }

    if (query.channel) {
      filterBase.channel = query.channel;
    }

    if (query.unreadOnly) {
      filterBase.unreadOnly = true;
    }

    const listFilters: ListFilters = {
      ...filterBase,
      order,
    };

    if (query.sort) {
      listFilters.sort = query.sort;
    }

    const [notificationsList, countResult] = await Promise.all([
      listNotificationsByUser.run(db, {
        filters: listFilters,
        limit: perPage,
        offset,
        user_id: userId,
      }),
      countNotificationsByUser.run(db, {
        filters: filterBase,
        user_id: userId,
      }),
    ]);

    const normalized: NotificationRecord[] = notificationsList.map((row) => ({
      ...row,
      props: asJsonObjectOrNull(row.props),
    }));

    return createPaginatedResponse({
      data: normalized,
      query,
      total: countResult.total,
    });
  },

  markAllAsRead(userId: string): Promise<number> {
    return withTransaction(db, async (tx) => {
      await markAllNotificationsRead.run(tx, {
        user_id: userId,
      });

      return getAffectedRows(tx);
    });
  },

  markAsRead(
    notificationId: string,
    userId: string
  ): Promise<NotificationRecord | null> {
    return withTransaction(db, async (tx) => {
      await markNotificationRead.run(tx, {
        id: notificationId,
        user_id: userId,
      });

      if ((await getAffectedRows(tx)) === 0) {
        return null;
      }

      const row = await getNotificationByIdAndUser.run(tx, {
        id: notificationId,
        user_id: userId,
      });

      return row ? { ...row, props: asJsonObjectOrNull(row.props) } : null;
    });
  },
};
