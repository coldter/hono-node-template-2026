update notifications
set read_at = now()
where id = :id
  and user_id = :user_id
  and channel = 'push'
  and read_at is null
returning
  id,
  user_id as "userId",
  type,
  channel,
  status,
  priority,
  subject,
  body,
  provider_message_id as "providerMessageId",
  error_message as "errorMessage",
  sent_at as "sentAt",
  delivered_at as "deliveredAt",
  read_at as "readAt",
  props,
  created_at as "createdAt",
  updated_at as "updatedAt"
