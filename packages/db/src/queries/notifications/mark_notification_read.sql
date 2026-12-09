update notifications
set read_at = utc_timestamp(6)
where id = :id
  and user_id = :user_id
  and channel = 'push'
  and read_at is null
