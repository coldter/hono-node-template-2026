select
  id,
  user_id as userId,
  type,
  title,
  body,
  data,
  read_at as readAt,
  created_at as createdAt
from notifications
where id = :id
  and user_id = :user_id
