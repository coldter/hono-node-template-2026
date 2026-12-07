select
  id,
  user_id as "userId",
  type_pattern as "typePattern",
  email_enabled as "emailEnabled",
  push_enabled as "pushEnabled",
  created_at as "createdAt",
  updated_at as "updatedAt"
from notification_preferences
where user_id = :user_id
order by type_pattern asc
