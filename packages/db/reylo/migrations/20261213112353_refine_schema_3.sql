alter table notifications
  drop index notifications_user_id_idx,
  add key notifications_user_created_idx (user_id, created_at);
