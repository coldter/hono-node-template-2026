import {
  countNotificationsByUser,
  countUnreadPushNotifications,
  getNotificationByIdAndUser,
  listNotificationsByUser,
  markAllNotificationsRead,
  markNotificationRead,
} from "@repo/db/queries/notifications";

import { db } from "@/db";
import {
  createPaginatedResponse,
  getPaginationParams,
} from "@/utils/pagination";

import { NOTIFICATIONS_SORT_COLUMN_VALUES } from "./constants";
import type { NotificationsSortColumn } from "./constants";
import type { ListNotificationsQuery, NotificationRecord } from "./types";

const VALID_NOTIFICATION_SORTS = new Set<string>(
  NOTIFICATIONS_SORT_COLUMN_VALUES
);

const toNotificationSort = (
  sort: string | undefined
): NotificationsSortColumn | undefined => {
  if (sort !== undefined && VALID_NOTIFICATION_SORTS.has(sort)) {
    // SAFETY: VALID_NOTIFICATION_SORTS contains exactly NotificationsSortColumn values.
    return sort as NotificationsSortColumn;
  }

  return undefined;
};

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
    const { perPage, offset, sort, order } = getPaginationParams(query);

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

    const validatedSort = toNotificationSort(sort);

    if (validatedSort) {
      listFilters.sort = validatedSort;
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
