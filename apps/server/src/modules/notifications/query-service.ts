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

import { db } from "@/db";

import type { ListNotificationsQuery, NotificationRecord } from "./types";

export const notificationQueryService = {
  findByIdAndUser(
    notificationId: string,
    userId: string
  ): Promise<NotificationRecord | null> {
    return getNotificationByIdAndUser.run(db, {
      id: notificationId,
      user_id: userId,
    });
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

    return createPaginatedResponse({
      data: notificationsList,
      query,
      total: countResult.total,
    });
  },

  async markAllAsRead(userId: string): Promise<number> {
    const result = await markAllNotificationsRead.run(db, {
      user_id: userId,
    });

    return result.length;
  },

  markAsRead(
    notificationId: string,
    userId: string
  ): Promise<NotificationRecord | null> {
    return markNotificationRead.run(db, {
      id: notificationId,
      user_id: userId,
    });
  },
};
