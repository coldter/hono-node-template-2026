insert into users (
  id,
  name,
  email,
  email_verified,
  failed_login_attempts,
  role_slugs,
  status
)
values (
  :id,
  :name,
  :email,
  :email_verified,
  0,
  :role_slugs,
  'active'
)
