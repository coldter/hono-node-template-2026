update users
set
  deactivated_at = utc_timestamp(6),
  deactivated_by = :actor_id,
  deactivated_reason = :reason,
  status = 'inactive'
where id = :id
  and status <> 'deleted'
