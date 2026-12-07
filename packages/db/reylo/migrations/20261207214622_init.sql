create table accounts (
  id character varying(255) not null,
  account_id text not null,
  provider_id text not null,
  user_id character varying(255) not null,
  access_token text,
  refresh_token text,
  id_token text,
  access_token_expires_at timestamp with time zone,
  refresh_token_expires_at timestamp with time zone,
  scope text,
  password text,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  constraint accounts_pkey primary key (id)
);
create table audit_logs (
  id character varying(255) not null,
  event text not null,
  actor_id character varying(255),
  actor_type text default 'user' not null,
  target_id character varying(255),
  target_type text,
  ip_address text,
  user_agent text,
  metadata jsonb,
  created_at timestamp with time zone default now() not null,
  constraint audit_logs_actor_type_check check (actor_type in ('user', 'system', 'api')),
  constraint audit_logs_metadata_object_check check (metadata is null or jsonb_typeof(metadata) = 'object'),
  constraint audit_logs_target_type_check check (target_type is null or target_type in ('user', 'role', 'session')),
  constraint audit_logs_pkey primary key (id)
);
create table notification_preferences (
  id character varying(255) not null,
  user_id character varying(255) not null,
  type_pattern character varying(100) not null,
  email_enabled boolean default true not null,
  push_enabled boolean default true not null,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  constraint notification_preferences_pkey primary key (id)
);
create table notifications (
  id character varying(255) not null,
  user_id character varying(255) not null,
  type character varying(100) not null,
  channel text not null,
  status text default 'pending' not null,
  priority text default 'medium' not null,
  subject text,
  body text,
  provider_message_id character varying(255),
  error_message text,
  sent_at timestamp with time zone,
  delivered_at timestamp with time zone,
  read_at timestamp with time zone,
  props jsonb,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  constraint notifications_channel_check check (channel in ('email', 'push')),
  constraint notifications_priority_check check (priority in ('low', 'medium', 'high', 'critical')),
  constraint notifications_props_object_check check (props is null or jsonb_typeof(props) = 'object'),
  constraint notifications_status_check check (status in ('pending', 'sent', 'delivered', 'failed', 'cancelled')),
  constraint notifications_pkey primary key (id)
);
create table push_tokens (
  id character varying(255) not null,
  user_id character varying(255) not null,
  session_id character varying(255),
  token text not null,
  platform text not null,
  device_id character varying(255),
  device_name character varying(100),
  is_active boolean default true not null,
  last_used_at timestamp with time zone,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  constraint push_tokens_platform_check check (platform in ('ios', 'android', 'web')),
  constraint push_tokens_pkey primary key (id)
);
create table roles (
  id character varying(255) not null,
  name character varying(32) not null,
  slug character varying(32) not null,
  description text,
  deleted_at timestamp with time zone,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  constraint roles_pkey primary key (id)
);
create table sessions (
  id character varying(255) not null,
  expires_at timestamp with time zone not null,
  token text not null,
  ip_address text,
  user_agent text,
  platform text default 'web',
  user_id character varying(255) not null,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  constraint sessions_platform_check check (platform in ('web', 'mobile')),
  constraint sessions_pkey primary key (id),
  constraint sessions_token_key unique (token)
);
create table two_factors (
  id character varying(255) not null,
  user_id character varying(255) not null,
  secret text,
  backup_codes text,
  failed_verification_count integer default 0,
  locked_until timestamp with time zone,
  verified boolean default true,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  constraint two_factors_pkey primary key (id)
);
create table users (
  id character varying(255) not null,
  name text not null,
  email text not null,
  email_verified boolean default false not null,
  image text,
  status text default 'active' not null,
  deactivated_at timestamp with time zone,
  deactivated_by character varying(255),
  deactivated_reason text,
  failed_login_attempts integer default 0 not null,
  locked_until timestamp with time zone,
  role_slugs text[] default '{}'::text[] not null,
  onboarding_completed_at timestamp with time zone,
  two_factor_enabled boolean default false not null,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  constraint users_role_slugs_no_nulls_check check (array_position(role_slugs, null) is null),
  constraint users_status_check check (status in ('active', 'inactive', 'locked', 'deleted')),
  constraint users_pkey primary key (id),
  constraint users_email_key unique (email)
);
create table verifications (
  id character varying(255) not null,
  identifier text not null,
  value text not null,
  expires_at timestamp with time zone not null,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  constraint verifications_pkey primary key (id)
);
alter table accounts add constraint accounts_user_id_fkey foreign key (user_id) references users(id) on delete cascade;
alter table audit_logs add constraint audit_logs_actor_id_fkey foreign key (actor_id) references users(id) on delete set null;
alter table notification_preferences add constraint notification_preferences_user_id_fkey foreign key (user_id) references users(id) on delete cascade;
alter table notifications add constraint notifications_user_id_fkey foreign key (user_id) references users(id) on delete cascade;
alter table push_tokens add constraint push_tokens_session_id_fkey foreign key (session_id) references sessions(id) on delete set null;
alter table push_tokens add constraint push_tokens_user_id_fkey foreign key (user_id) references users(id) on delete cascade;
alter table sessions add constraint sessions_user_id_fkey foreign key (user_id) references users(id) on delete cascade;
alter table two_factors add constraint two_factors_user_id_fkey foreign key (user_id) references users(id) on delete cascade;
alter table users add constraint users_deactivated_by_fkey foreign key (deactivated_by) references users(id) on delete set null;
create index accounts_user_id_idx on accounts (user_id);
create index audit_logs_actor_id_idx on audit_logs (actor_id);
create index audit_logs_created_at_idx on audit_logs (created_at);
create index audit_logs_event_idx on audit_logs (event);
create index audit_logs_target_idx on audit_logs (target_id, target_type);
create unique index notification_preferences_user_type_idx
  on notification_preferences (user_id, type_pattern);
create index notifications_created_at_idx on notifications (created_at);
create index notifications_status_idx on notifications (status);
create index notifications_type_idx on notifications (type);
create index notifications_unread_push_idx on notifications (user_id)
  where channel = 'push' and read_at is null and status in ('sent', 'delivered');
create index notifications_user_id_idx on notifications (user_id);
create index push_tokens_active_idx on push_tokens (is_active);
create index push_tokens_session_id_idx on push_tokens (session_id);
create unique index push_tokens_token_idx on push_tokens (token);
create index push_tokens_user_id_idx on push_tokens (user_id);
create unique index roles_name_unique on roles (name) where deleted_at is null;
create unique index roles_slug_unique on roles (slug) where deleted_at is null;
create index sessions_user_id_idx on sessions (user_id);
create index two_factors_user_id_idx on two_factors (user_id);
create index users_created_at_idx on users (created_at);
create index users_role_slugs_idx on users using gin (role_slugs);
create index users_status_idx on users (status);
create index verifications_identifier_idx on verifications (identifier);
create function set_updated_at() returns trigger language plpgsql as $$
begin
  if new.updated_at is not distinct from old.updated_at then
    new.updated_at := current_timestamp;
  end if;
  return new;
end $$;
create trigger accounts_set_updated_at before update on accounts
  for each row execute function set_updated_at();
create trigger notification_preferences_set_updated_at before update on notification_preferences
  for each row execute function set_updated_at();
create trigger notifications_set_updated_at before update on notifications
  for each row execute function set_updated_at();
create trigger push_tokens_set_updated_at before update on push_tokens
  for each row execute function set_updated_at();
create trigger roles_set_updated_at before update on roles
  for each row execute function set_updated_at();
create trigger sessions_set_updated_at before update on sessions
  for each row execute function set_updated_at();
create trigger two_factors_set_updated_at before update on two_factors
  for each row execute function set_updated_at();
create trigger users_set_updated_at before update on users
  for each row execute function set_updated_at();
create trigger verifications_set_updated_at before update on verifications
  for each row execute function set_updated_at();
