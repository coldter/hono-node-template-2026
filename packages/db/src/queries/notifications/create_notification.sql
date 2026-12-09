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
