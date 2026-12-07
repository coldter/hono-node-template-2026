select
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
from users
where id = :id
