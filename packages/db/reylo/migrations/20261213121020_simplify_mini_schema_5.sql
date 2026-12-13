alter table users
  drop index users_created_at_idx,
  drop index users_deactivated_by_fk,
  drop index users_role_slugs_idx,
  drop index users_status_idx,
  drop column deactivated_at,
  drop column deactivated_by,
  drop column deactivated_reason,
  drop column failed_login_attempts,
  drop column locked_until,
  modify column status enum('active','inactive','deleted') not null default 'active';
