with input as (
  select
    f ->> '$.type' as type,
    coalesce(json_extract(f, '$.unreadOnly') = cast('true' as json), false) as unread_only,
    coalesce(f ->> '$.order', 'desc') as sort_order
  from (
    select :filters::json('{
      "type": "object",
      "properties": {
        "type": { "type": "string" },
        "unreadOnly": { "type": "boolean" },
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
  n.title,
  n.body,
  n.data,
  n.read_at as readAt,
  n.created_at as createdAt
from notifications n, input
where n.user_id = :user_id
  and (input.type is null or n.type = input.type)
  and (not input.unread_only or n.read_at is null)
order by
  case when input.sort_order = 'asc' then n.created_at end asc,
  case when input.sort_order = 'desc' then n.created_at end desc,
  n.id desc
limit :limit::int
offset :offset::int
