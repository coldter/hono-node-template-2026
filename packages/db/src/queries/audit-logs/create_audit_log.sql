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
returning
  id,
  event,
  actor_id as "actorId",
  actor_type as "actorType",
  target_id as "targetId",
  target_type as "targetType",
  ip_address as "ipAddress",
  user_agent as "userAgent",
  metadata,
  created_at as "createdAt"
