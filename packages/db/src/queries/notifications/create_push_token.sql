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
