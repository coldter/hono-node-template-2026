with input as (
  select
    f ->> '$.type' as type,
    coalesce(json_extract(f, '$.unreadOnly') = cast('true' as json), false) as unread_only
  from (
    select :filters::json('{
      "type": "object",
      "properties": {
        "type": { "type": "string" },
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
  and (not input.unread_only or n.read_at is null)
