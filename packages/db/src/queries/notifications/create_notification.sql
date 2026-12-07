insert into notifications (
  id,
  user_id,
  type,
  channel,
  status,
  priority,
  subject,
  body,
  props
)
values (
  :id,
  :user_id,
  :type,
  :channel,
  'pending',
  :priority,
  :subject,
  :body,
  :props
)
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
