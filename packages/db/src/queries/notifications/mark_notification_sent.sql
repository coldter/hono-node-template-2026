update notifications
set
  status = 'sent',
  sent_at = now(),
  error_message = null,
  provider_message_id = coalesce(:provider_message_id::nullable(varchar), provider_message_id)
where id = :id
