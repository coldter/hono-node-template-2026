with input as (
  select
    :max_attempts::int as max_attempts,
    :locked_until::datetime as locked_until
)
update users
join input
set
  users.locked_until = case
    when users.failed_login_attempts + 1 >= input.max_attempts then input.locked_until
    else users.locked_until
  end,
  users.status = case
    when users.failed_login_attempts + 1 >= input.max_attempts then 'locked'
    else users.status
  end,
  users.failed_login_attempts = users.failed_login_attempts + 1
where users.id = :id
