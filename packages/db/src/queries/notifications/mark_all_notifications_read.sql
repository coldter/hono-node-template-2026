update notifications
set read_at = now()
where user_id = :user_id
  and channel = 'push'
  and read_at is null
  and status in ('sent', 'delivered')
returning id
