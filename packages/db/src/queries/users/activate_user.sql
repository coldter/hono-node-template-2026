update users
set
  deactivated_at = null,
  deactivated_by = null,
  deactivated_reason = null,
  failed_login_attempts = 0,
  locked_until = null,
  status = 'active'
where id = :id
  and status = 'inactive'
