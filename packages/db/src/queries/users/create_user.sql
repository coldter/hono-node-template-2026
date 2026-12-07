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
returning
  id,
  name,
  email,
  email_verified as "emailVerified",
  image,
  status,
  deactivated_at as "deactivatedAt",
  deactivated_by as "deactivatedBy",
  deactivated_reason as "deactivatedReason",
  failed_login_attempts as "failedLoginAttempts",
  locked_until as "lockedUntil",
  role_slugs as "roleSlugs",
  created_at as "createdAt",
  updated_at as "updatedAt"
