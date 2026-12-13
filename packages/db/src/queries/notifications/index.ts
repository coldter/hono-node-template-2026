export { default as countNotificationsByUser } from "./count_notifications_by_user.sql";

export { default as countUnreadNotifications } from "./count_unread_notifications.sql";

export { default as createNotification } from "./create_notification.sql";

export { default as createPushToken } from "./create_push_token.sql";

export { default as deactivatePushToken } from "./deactivate_push_token.sql";

export { default as deletePushTokenByToken } from "./delete_push_token_by_token.sql";

export { default as getNotificationByIdAndUser } from "./get_notification_by_id_and_user.sql";

export { default as getPushTokenById } from "./get_push_token_by_id.sql";

export { default as getPushTokenByToken } from "./get_push_token_by_token.sql";

export { default as listActivePushTokens } from "./list_active_push_tokens.sql";

export { default as listNotificationsByUser } from "./list_notifications_by_user.sql";

export { default as markAllNotificationsRead } from "./mark_all_notifications_read.sql";

export { default as markNotificationRead } from "./mark_notification_read.sql";

export { default as updatePushToken } from "./update_push_token.sql";

export type { Row as NotificationRow } from "./list_notifications_by_user.sql";

export type { Row as PushTokenRow } from "./get_push_token_by_token.sql";
