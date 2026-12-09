update notifications
set
  status = 'sent',
  sent_at = utc_timestamp(6),
  error_message = null,
  provider_message_id = coalesce(:provider_message_id::nullable(text), provider_message_id)
where id = :id
