insert into audit_logs (
  id,
  event,
  actor_id,
  actor_type,
  target_id,
  target_type,
  ip_address,
  user_agent,
  metadata
)
values (
  :id,
  :event,
  :actor_id,
  :actor_type,
  :target_id,
  :target_type,
  :ip_address,
  :user_agent,
  :metadata
)
