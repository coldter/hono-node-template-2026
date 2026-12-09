with input as (
  select
    f ->> '$.type' as type,
    f ->> '$.status' as status,
    f ->> '$.channel' as channel,
    coalesce(json_extract(f, '$.unreadOnly') = cast('true' as json), false) as unread_only,
    coalesce(f ->> '$.sort', 'createdAt') as sort,
    coalesce(f ->> '$.order', 'desc') as sort_order
  from (
    select :filters::json('{
      "type": "object",
      "properties": {
        "type": { "type": "string" },
        "status": { "enum": ["pending", "sent", "delivered", "failed", "cancelled"] },
        "channel": { "enum": ["email", "push"] },
        "unreadOnly": { "type": "boolean" },
        "sort": { "enum": ["createdAt", "status", "type"] },
        "order": { "enum": ["asc", "desc"] }
      },
      "additionalProperties": false
    }') as f
  ) as params
)
select
  n.id,
  n.user_id as userId,
  n.type,
  n.channel,
  n.status,
  n.priority,
  n.subject,
  n.body,
  n.provider_message_id as providerMessageId,
  n.error_message as errorMessage,
  n.sent_at as sentAt,
  n.delivered_at as deliveredAt,
  n.read_at as readAt,
  n.props,
  n.created_at as createdAt,
  n.updated_at as updatedAt
from notifications n, input
where n.user_id = :user_id
  and (input.type is null or n.type = input.type)
  and (input.channel is null or n.channel = input.channel)
  and (
    case
      when input.status is not null then n.status = input.status
      when input.unread_only then n.channel = 'push' and n.read_at is null and n.status in ('sent', 'delivered')
      else true
    end
  )
order by
  case when input.sort = 'status' and input.sort_order = 'asc' then n.status end asc,
  case when input.sort = 'status' and input.sort_order = 'desc' then n.status end desc,
  case when input.sort = 'type' and input.sort_order = 'asc' then n.type end asc,
  case when input.sort = 'type' and input.sort_order = 'desc' then n.type end desc,
  case when input.sort = 'createdAt' and input.sort_order = 'asc' then n.created_at end asc,
  case when input.sort = 'createdAt' and input.sort_order = 'desc' then n.created_at end desc,
  n.id desc
limit :limit::int
offset :offset::int
