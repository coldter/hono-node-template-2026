update users
set
  failed_login_attempts = 0,
  locked_until = null
where email = :email
  and (failed_login_attempts > 0 or locked_until is not null)
