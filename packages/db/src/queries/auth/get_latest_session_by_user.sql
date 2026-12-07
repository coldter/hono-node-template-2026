select
  created_at as "createdAt",
  ip_address as "ipAddress",
  user_agent as "userAgent"
from sessions
where user_id = :user_id
order by created_at desc
limit 1
