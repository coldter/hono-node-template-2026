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
  key accounts_provider_account_idx (provider_id, account_id),
  key accounts_user_id_idx (user_id)
);

create table notifications (
  id varchar(255) not null,
  user_id varchar(255) not null,
  type varchar(100) not null,
  title varchar(255) not null,
  body text not null,
  data json,
  read_at datetime(6),
  created_at datetime(6) not null default (utc_timestamp(6)),
  primary key (id),
  key notifications_user_created_idx (user_id, created_at),
  key notifications_user_unread_idx (user_id, read_at, created_at),
  constraint notifications_data_object_check check (((data is null) or json_schema_valid(_utf8mb4'{"type":"object"}', data)))
);

create table push_tokens (
  id varchar(255) not null,
  user_id varchar(255) not null,
  session_id varchar(255),
  token varchar(512) collate utf8mb4_0900_as_cs not null,
  platform enum('ios','android','web') not null,
  device_id varchar(255),
  device_name varchar(100),
  is_active tinyint(1) not null default '1',
  last_used_at datetime(6),
  created_at datetime(6) not null default (utc_timestamp(6)),
  updated_at datetime(6) not null default (utc_timestamp(6)),
  primary key (id),
  key push_tokens_session_id_idx (session_id),
  unique key push_tokens_token_idx (token),
  key push_tokens_user_active_created_idx (user_id, is_active, created_at)
);

create table sessions (
  id varchar(255) not null,
  expires_at datetime(6) not null,
  token varchar(255) collate utf8mb4_0900_as_cs not null,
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
  failed_verification_count int not null default '0',
  locked_until datetime(6),
  verified tinyint(1) not null default '1',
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
  status enum('active','inactive','deleted') not null default 'active',
  role_slugs json not null default (json_array()),
  two_factor_enabled tinyint(1) not null default '0',
  created_at datetime(6) not null default (utc_timestamp(6)),
  updated_at datetime(6) not null default (utc_timestamp(6)),
  primary key (id),
  unique key users_email_unique (email),
  constraint users_role_slugs_schema_check check (json_schema_valid(_utf8mb4'{"type":"array","items":{"type":"string"}}', role_slugs))
);

create table verifications (
  id varchar(255) not null,
  identifier varchar(255) collate utf8mb4_0900_as_cs not null,
  value text collate utf8mb4_0900_as_cs not null,
  expires_at datetime(6) not null,
  created_at datetime(6) not null default (utc_timestamp(6)),
  updated_at datetime(6) not null default (utc_timestamp(6)),
  primary key (id),
  key verifications_identifier_idx (identifier)
);

alter table accounts add constraint accounts_user_id_fk foreign key (user_id) references users (id) on delete cascade;

alter table notifications add constraint notifications_user_id_fk foreign key (user_id) references users (id) on delete cascade;

alter table push_tokens add constraint push_tokens_session_id_fk foreign key (session_id) references sessions (id) on delete set null;

alter table push_tokens add constraint push_tokens_user_id_fk foreign key (user_id) references users (id) on delete cascade;

alter table sessions add constraint sessions_user_id_fk foreign key (user_id) references users (id) on delete cascade;

alter table two_factors add constraint two_factors_user_id_fk foreign key (user_id) references users (id) on delete cascade;

create trigger accounts_set_updated_at before update on accounts for each row set new.updated_at = if(new.updated_at <=> old.updated_at, utc_timestamp(6), new.updated_at);

create trigger push_tokens_set_updated_at before update on push_tokens for each row set new.updated_at = if(new.updated_at <=> old.updated_at, utc_timestamp(6), new.updated_at);

create trigger sessions_set_updated_at before update on sessions for each row set new.updated_at = if(new.updated_at <=> old.updated_at, utc_timestamp(6), new.updated_at);

create trigger two_factors_set_updated_at before update on two_factors for each row set new.updated_at = if(new.updated_at <=> old.updated_at, utc_timestamp(6), new.updated_at);

create trigger users_set_updated_at before update on users for each row set new.updated_at = if(new.updated_at <=> old.updated_at, utc_timestamp(6), new.updated_at);

create trigger verifications_set_updated_at before update on verifications for each row set new.updated_at = if(new.updated_at <=> old.updated_at, utc_timestamp(6), new.updated_at);
