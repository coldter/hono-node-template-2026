update users
set
  deactivated_at = now(),
  deactivated_by = :actor_id,
  deactivated_reason = :reason,
  status = 'inactive'
where id = :id
returning id
