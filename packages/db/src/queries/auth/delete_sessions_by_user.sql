delete from sessions
where user_id = :user_id
returning
  created_at as "createdAt",
  ip_address as "ipAddress",
  user_agent as "userAgent"
