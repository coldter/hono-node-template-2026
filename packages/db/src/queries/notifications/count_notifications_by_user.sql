with input as (
  select
    f ->> '$.type' as type,
    f ->> '$.status' as status,
    f ->> '$.channel' as channel,
    coalesce(json_extract(f, '$.unreadOnly') = cast('true' as json), false) as unread_only
  from (
    select :filters::json('{
      "type": "object",
      "properties": {
        "type": { "type": "string" },
        "status": { "enum": ["pending", "sent", "delivered", "failed", "cancelled"] },
        "channel": { "enum": ["email", "push"] },
        "unreadOnly": { "type": "boolean" }
      },
      "additionalProperties": false
    }') as f
  ) as params
)
select coalesce(cast(count(*) as double), 0) as total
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
