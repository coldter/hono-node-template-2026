insert into push_tokens (
  id,
  user_id,
  session_id,
  token,
  platform,
  device_id,
  device_name,
  is_active
)
values (
  :id,
  :user_id,
  :session_id,
  :token,
  :platform,
  :device_id,
  :device_name,
  true
)
returning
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
