select
  id,
  user_id as "userId",
  session_id as "sessionId",
  token,
  platform,
  device_id as "deviceId",
  device_name as "deviceName",
  is_active as "isActive",
  last_used_at as "lastUsedAt",
  created_at as "createdAt",
  updated_at as "updatedAt"
from push_tokens
where user_id = :user_id
  and is_active = true
order by created_at desc, id desc
