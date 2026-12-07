select
  id,
  status,
  failed_login_attempts as "failedLoginAttempts",
  locked_until as "lockedUntil"
from users
where email = :email
