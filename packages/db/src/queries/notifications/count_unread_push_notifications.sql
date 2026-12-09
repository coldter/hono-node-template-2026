select coalesce(cast(count(*) as double), 0) as total
from notifications
where user_id = :user_id
  and channel = 'push'
  and read_at is null
  and status in ('sent', 'delivered')
