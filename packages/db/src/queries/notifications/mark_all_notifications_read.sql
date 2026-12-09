update notifications
set read_at = utc_timestamp(6)
where user_id = :user_id
  and channel = 'push'
  and read_at is null
  and status in ('sent', 'delivered')
