update push_tokens
set
  user_id = :user_id,
  session_id = :session_id,
  platform = :platform,
  device_id = coalesce(:device_id::nullable(text), device_id),
  device_name = coalesce(:device_name::nullable(text), device_name),
  is_active = true,
  last_used_at = utc_timestamp(6)
where id = :id
