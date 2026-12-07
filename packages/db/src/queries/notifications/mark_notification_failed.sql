update notifications
set
  status = 'failed',
  error_message = :error_message
where id = :id
