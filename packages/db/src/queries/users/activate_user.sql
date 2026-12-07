update users
set
  deactivated_at = null,
  deactivated_by = null,
  deactivated_reason = null,
  status = 'active'
where id = :id
returning id
