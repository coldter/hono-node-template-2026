alter table push_tokens
  drop index push_tokens_active_idx,
  drop index push_tokens_user_id_idx,
  modify column token varchar(512) collate utf8mb4_0900_as_cs not null,
  add key push_tokens_user_active_created_idx (user_id, is_active, created_at);
