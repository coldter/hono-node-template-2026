create function set_updated_at() returns trigger language plpgsql as $$
begin
  if new.updated_at is not distinct from old.updated_at then
    new.updated_at := current_timestamp;
  end if;
  return new;
end $$;

create table users (
  id varchar(255) primary key,
  name text not null,
  email text not null unique,
  email_verified boolean not null default false,
  image text,
  status text not null default 'active'
    constraint users_status_check check (status in ('active', 'inactive', 'locked', 'deleted')),
  deactivated_at timestamptz,
  deactivated_by varchar(255) references users (id) on delete set null,
  deactivated_reason text,
  failed_login_attempts integer not null default 0,
  locked_until timestamptz,
  role_slugs text[] not null default '{}'::text[]
    constraint users_role_slugs_no_nulls_check check (array_position(role_slugs, null) is null),
  onboarding_completed_at timestamptz,
  two_factor_enabled boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index users_created_at_idx on users (created_at);
create index users_status_idx on users (status);
create index users_role_slugs_idx on users using gin (role_slugs);

create trigger users_set_updated_at before update on users
  for each row execute function set_updated_at();

create table sessions (
  id varchar(255) primary key,
  expires_at timestamptz not null,
  token text not null unique,
  ip_address text,
  user_agent text,
  platform text default 'web'
    constraint sessions_platform_check check (platform in ('web', 'mobile')),
  user_id varchar(255) not null references users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index sessions_user_id_idx on sessions (user_id);

create trigger sessions_set_updated_at before update on sessions
  for each row execute function set_updated_at();

create table accounts (
  id varchar(255) primary key,
  account_id text not null,
  provider_id text not null,
  user_id varchar(255) not null references users (id) on delete cascade,
  access_token text,
  refresh_token text,
  id_token text,
  access_token_expires_at timestamptz,
  refresh_token_expires_at timestamptz,
  scope text,
  password text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index accounts_user_id_idx on accounts (user_id);

create trigger accounts_set_updated_at before update on accounts
  for each row execute function set_updated_at();

create table verifications (
  id varchar(255) primary key,
  identifier text not null,
  value text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index verifications_identifier_idx on verifications (identifier);

create trigger verifications_set_updated_at before update on verifications
  for each row execute function set_updated_at();

create table two_factors (
  id varchar(255) primary key,
  user_id varchar(255) not null references users (id) on delete cascade,
  secret text,
  backup_codes text,
  failed_verification_count integer default 0,
  locked_until timestamptz,
  verified boolean default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index two_factors_user_id_idx on two_factors (user_id);

create trigger two_factors_set_updated_at before update on two_factors
  for each row execute function set_updated_at();

create table roles (
  id varchar(255) primary key,
  name varchar(32) not null,
  slug varchar(32) not null,
  description text,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index roles_name_unique on roles (name) where deleted_at is null;
create unique index roles_slug_unique on roles (slug) where deleted_at is null;

create trigger roles_set_updated_at before update on roles
  for each row execute function set_updated_at();

create table audit_logs (
  id varchar(255) primary key,
  event text not null,
  actor_id varchar(255) references users (id) on delete set null,
  actor_type text not null default 'user'
    constraint audit_logs_actor_type_check check (actor_type in ('user', 'system', 'api')),
  target_id varchar(255),
  target_type text
    constraint audit_logs_target_type_check check (target_type is null or target_type in ('user', 'role', 'session')),
  ip_address text,
  user_agent text,
  metadata jsonb
    constraint audit_logs_metadata_object_check check (metadata is null or jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now()
);

create index audit_logs_event_idx on audit_logs (event);
create index audit_logs_actor_id_idx on audit_logs (actor_id);
create index audit_logs_target_idx on audit_logs (target_id, target_type);
create index audit_logs_created_at_idx on audit_logs (created_at);

create table notifications (
  id varchar(255) primary key,
  user_id varchar(255) not null references users (id) on delete cascade,
  type varchar(100) not null,
  channel text not null
    constraint notifications_channel_check check (channel in ('email', 'push')),
  status text not null default 'pending'
    constraint notifications_status_check check (status in ('pending', 'sent', 'delivered', 'failed', 'cancelled')),
  priority text not null default 'medium'
    constraint notifications_priority_check check (priority in ('low', 'medium', 'high', 'critical')),
  subject text,
  body text,
  provider_message_id varchar(255),
  error_message text,
  sent_at timestamptz,
  delivered_at timestamptz,
  read_at timestamptz,
  props jsonb
    constraint notifications_props_object_check check (props is null or jsonb_typeof(props) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index notifications_user_id_idx on notifications (user_id);
create index notifications_type_idx on notifications (type);
create index notifications_status_idx on notifications (status);
create index notifications_created_at_idx on notifications (created_at);
create index notifications_unread_push_idx on notifications (user_id)
  where channel = 'push' and read_at is null and status in ('sent', 'delivered');

create trigger notifications_set_updated_at before update on notifications
  for each row execute function set_updated_at();

create table notification_preferences (
  id varchar(255) primary key,
  user_id varchar(255) not null references users (id) on delete cascade,
  type_pattern varchar(100) not null,
  email_enabled boolean not null default true,
  push_enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index notification_preferences_user_type_idx
  on notification_preferences (user_id, type_pattern);

create trigger notification_preferences_set_updated_at before update on notification_preferences
  for each row execute function set_updated_at();

create table push_tokens (
  id varchar(255) primary key,
  user_id varchar(255) not null references users (id) on delete cascade,
  session_id varchar(255) references sessions (id) on delete set null,
  token text not null,
  platform text not null
    constraint push_tokens_platform_check check (platform in ('ios', 'android', 'web')),
  device_id varchar(255),
  device_name varchar(100),
  is_active boolean not null default true,
  last_used_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index push_tokens_user_id_idx on push_tokens (user_id);
create index push_tokens_session_id_idx on push_tokens (session_id);
create unique index push_tokens_token_idx on push_tokens (token);
create index push_tokens_active_idx on push_tokens (is_active);

create trigger push_tokens_set_updated_at before update on push_tokens
  for each row execute function set_updated_at();
