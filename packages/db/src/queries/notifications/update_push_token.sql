update push_tokens
set
  user_id = :user_id,
  session_id = :session_id,
  platform = :platform,
  device_id = coalesce(:device_id::nullable(varchar), device_id),
  device_name = coalesce(:device_name::nullable(varchar), device_name),
  is_active = true,
  last_used_at = now()
where id = :id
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
