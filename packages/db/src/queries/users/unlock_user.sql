update users
set
  failed_login_attempts = 0,
  locked_until = null,
  status = 'active'
where id = :id
  and status = 'locked'
