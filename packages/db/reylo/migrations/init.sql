create table accounts (
  id varchar(255) not null,
  account_id varchar(255) not null,
  provider_id varchar(255) not null,
  user_id varchar(255) not null,
  access_token text,
  refresh_token text,
  id_token text,
  access_token_expires_at datetime(6),
  refresh_token_expires_at datetime(6),
  scope text,
  password text,
  created_at datetime(6) not null default (utc_timestamp(6)),
  updated_at datetime(6) not null default (utc_timestamp(6)),
  primary key (id),
  key accounts_user_id_idx (user_id)
);

create table audit_logs (
  id varchar(255) not null,
  event varchar(255) not null,
  actor_id varchar(255),
  actor_type enum('user','system','api') not null default 'user',
  target_id varchar(255),
  target_type enum('user','role','session'),
  ip_address varchar(255),
  user_agent text,
  metadata json,
  created_at datetime(6) not null default (utc_timestamp(6)),
  primary key (id),
  key audit_logs_actor_id_idx (actor_id),
  key audit_logs_created_at_idx (created_at),
  key audit_logs_event_idx (event),
  key audit_logs_target_idx (target_id, target_type),
  constraint audit_logs_metadata_object_check check (((metadata is null) or json_schema_valid(_utf8mb4'{"type":"object"}', metadata)))
);

create table notification_preferences (
  id varchar(255) not null,
  user_id varchar(255) not null,
  type_pattern varchar(100) not null,
  email_enabled tinyint(1) not null default '1',
  push_enabled tinyint(1) not null default '1',
  created_at datetime(6) not null default (utc_timestamp(6)),
  updated_at datetime(6) not null default (utc_timestamp(6)),
  primary key (id),
  unique key notification_preferences_user_type_idx (user_id, type_pattern)
);

create table notifications (
  id varchar(255) not null,
  user_id varchar(255) not null,
  type varchar(100) not null,
  channel enum('email','push') not null,
  status enum('pending','sent','delivered','failed','cancelled') not null default 'pending',
  priority enum('low','medium','high','critical') not null default 'medium',
  subject text,
  body text,
  provider_message_id varchar(255),
  error_message text,
  sent_at datetime(6),
  delivered_at datetime(6),
  read_at datetime(6),
  props json,
  created_at datetime(6) not null default (utc_timestamp(6)),
  updated_at datetime(6) not null default (utc_timestamp(6)),
  primary key (id),
  key notifications_created_at_idx (created_at),
  key notifications_status_idx (status),
  key notifications_type_idx (type),
  key notifications_unread_push_idx (user_id, channel, read_at, status),
  key notifications_user_id_idx (user_id),
  constraint notifications_props_object_check check (((props is null) or json_schema_valid(_utf8mb4'{"type":"object"}', props)))
);

create table push_tokens (
  id varchar(255) not null,
  user_id varchar(255) not null,
  session_id varchar(255),
  token varchar(512) not null,
  platform enum('ios','android','web') not null,
  device_id varchar(255),
  device_name varchar(100),
  is_active tinyint(1) not null default '1',
  last_used_at datetime(6),
  created_at datetime(6) not null default (utc_timestamp(6)),
  updated_at datetime(6) not null default (utc_timestamp(6)),
  primary key (id),
  key push_tokens_active_idx (is_active),
  key push_tokens_session_id_idx (session_id),
  unique key push_tokens_token_idx (token),
  key push_tokens_user_id_idx (user_id)
);

create table roles (
  id varchar(255) not null,
  name varchar(32) not null,
  slug varchar(32) not null,
  description text,
  deleted_at datetime(6),
  active_name varchar(32) generated always as (if((deleted_at is null), name, null)) virtual,
  active_slug varchar(32) generated always as (if((deleted_at is null), slug, null)) virtual,
  created_at datetime(6) not null default (utc_timestamp(6)),
  updated_at datetime(6) not null default (utc_timestamp(6)),
  primary key (id),
  key roles_deleted_at_idx (deleted_at, name, id),
  unique key roles_name_unique (active_name),
  unique key roles_slug_unique (active_slug)
);

create table sessions (
  id varchar(255) not null,
  expires_at datetime(6) not null,
  token varchar(255) not null,
  ip_address varchar(255),
  user_agent text,
  platform enum('web','mobile') default 'web',
  user_id varchar(255) not null,
  created_at datetime(6) not null default (utc_timestamp(6)),
  updated_at datetime(6) not null default (utc_timestamp(6)),
  primary key (id),
  unique key sessions_token_unique (token),
  key sessions_user_id_idx (user_id, created_at)
);

create table two_factors (
  id varchar(255) not null,
  user_id varchar(255) not null,
  secret text,
  backup_codes text,
  failed_verification_count int default '0',
  locked_until datetime(6),
  verified tinyint(1) default '1',
  created_at datetime(6) not null default (utc_timestamp(6)),
  updated_at datetime(6) not null default (utc_timestamp(6)),
  primary key (id),
  key two_factors_user_id_idx (user_id)
);

create table users (
  id varchar(255) not null,
  name varchar(255) not null,
  email varchar(255) not null,
  email_verified tinyint(1) not null default '0',
  image text,
  status enum('active','inactive','locked','deleted') not null default 'active',
  deactivated_at datetime(6),
  deactivated_by varchar(255),
  deactivated_reason text,
  failed_login_attempts int not null default '0',
  locked_until datetime(6),
  role_slugs json not null default (json_array()),
  onboarding_completed_at datetime(6),
  two_factor_enabled tinyint(1) not null default '0',
  created_at datetime(6) not null default (utc_timestamp(6)),
  updated_at datetime(6) not null default (utc_timestamp(6)),
  primary key (id),
  key users_created_at_idx (created_at),
  unique key users_email_unique (email),
  key users_role_slugs_idx ((cast(role_slugs as char(64) array))),
  key users_status_idx (status),
  constraint users_role_slugs_schema_check check (json_schema_valid(_utf8mb4'{"type":"array","items":{"type":"string"}}', role_slugs))
);

create table verifications (
  id varchar(255) not null,
  identifier varchar(255) not null,
  value text not null,
  expires_at datetime(6) not null,
  created_at datetime(6) not null default (utc_timestamp(6)),
  updated_at datetime(6) not null default (utc_timestamp(6)),
  primary key (id),
  key verifications_identifier_idx (identifier)
);

alter table accounts add constraint accounts_user_id_fk foreign key (user_id) references users (id) on delete cascade;

alter table audit_logs add constraint audit_logs_actor_id_fk foreign key (actor_id) references users (id) on delete set null;

alter table notification_preferences add constraint notification_preferences_user_id_fk foreign key (user_id) references users (id) on delete cascade;

alter table notifications add constraint notifications_user_id_fk foreign key (user_id) references users (id) on delete cascade;

alter table push_tokens add constraint push_tokens_session_id_fk foreign key (session_id) references sessions (id) on delete set null;

alter table push_tokens add constraint push_tokens_user_id_fk foreign key (user_id) references users (id) on delete cascade;

alter table sessions add constraint sessions_user_id_fk foreign key (user_id) references users (id) on delete cascade;

alter table two_factors add constraint two_factors_user_id_fk foreign key (user_id) references users (id) on delete cascade;

alter table users add constraint users_deactivated_by_fk foreign key (deactivated_by) references users (id) on delete set null;

create trigger accounts_set_updated_at before update on accounts for each row set new.updated_at = if(new.updated_at <=> old.updated_at, utc_timestamp(6), new.updated_at);

create trigger notification_preferences_set_updated_at before update on notification_preferences for each row set new.updated_at = if(new.updated_at <=> old.updated_at, utc_timestamp(6), new.updated_at);

create trigger notifications_set_updated_at before update on notifications for each row set new.updated_at = if(new.updated_at <=> old.updated_at, utc_timestamp(6), new.updated_at);

create trigger push_tokens_set_updated_at before update on push_tokens for each row set new.updated_at = if(new.updated_at <=> old.updated_at, utc_timestamp(6), new.updated_at);

create trigger roles_set_updated_at before update on roles for each row set new.updated_at = if(new.updated_at <=> old.updated_at, utc_timestamp(6), new.updated_at);

create trigger sessions_set_updated_at before update on sessions for each row set new.updated_at = if(new.updated_at <=> old.updated_at, utc_timestamp(6), new.updated_at);

create trigger two_factors_set_updated_at before update on two_factors for each row set new.updated_at = if(new.updated_at <=> old.updated_at, utc_timestamp(6), new.updated_at);

create trigger users_set_updated_at before update on users for each row set new.updated_at = if(new.updated_at <=> old.updated_at, utc_timestamp(6), new.updated_at);

create trigger verifications_set_updated_at before update on verifications for each row set new.updated_at = if(new.updated_at <=> old.updated_at, utc_timestamp(6), new.updated_at);
