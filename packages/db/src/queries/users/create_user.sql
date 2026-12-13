insert into users (
  id,
  name,
  email,
  email_verified,
  role_slugs,
  status
)
values (
  :id,
  :name,
  :email,
  :email_verified,
  :role_slugs,
  'active'
)
