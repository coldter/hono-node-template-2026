update users
set
  failed_login_attempts = :failed_login_attempts,
  locked_until = coalesce(:locked_until::nullable(timestamptz), locked_until),
  status = coalesce(:status::nullable(text), status)
where id = :id
