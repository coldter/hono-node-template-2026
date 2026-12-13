with input as (
  select
    f ->> '$.eventExact' as event_exact,
    f ->> '$.eventPrefix' as event_prefix,
    f ->> '$.actorId' as actor_id,
    f ->> '$.targetId' as target_id,
    f ->> '$.targetType' as target_type,
    cast(f ->> '$.startDate' as datetime(6)) as start_date,
    cast(f ->> '$.endDate' as datetime(6)) as end_date,
    coalesce(f ->> '$.sort', 'createdAt') as sort,
    coalesce(f ->> '$.order', 'desc') as sort_order
  from (
    select :filters::json('{
      "type": "object",
      "properties": {
        "eventExact": { "type": "string" },
        "eventPrefix": { "type": "string" },
        "actorId": { "type": "string" },
        "targetId": { "type": "string" },
        "targetType": { "enum": ["user", "role", "session"] },
        "startDate": { "type": "string" },
        "endDate": { "type": "string" },
        "sort": { "enum": ["actorType", "createdAt", "event", "ipAddress", "targetType"] },
        "order": { "enum": ["asc", "desc"] }
      },
      "additionalProperties": false
    }') as f
  ) as params
)
select
  a.id,
  a.event,
  a.actor_id as actorId,
  a.actor_type as actorType,
  a.target_id as targetId,
  a.target_type as targetType,
  a.ip_address as ipAddress,
  a.user_agent as userAgent,
  a.metadata,
  a.created_at as createdAt
from audit_logs a, input
where (input.event_exact is null or a.event = input.event_exact)
  and (input.event_prefix is null or a.event like concat(input.event_prefix, '%') escape '\\')
  and (input.actor_id is null or a.actor_id = input.actor_id)
  and (input.target_id is null or a.target_id = input.target_id)
  and (input.target_type is null or a.target_type = input.target_type)
  and (input.start_date is null or a.created_at >= input.start_date)
  and (input.end_date is null or a.created_at <= input.end_date)
order by
  case when input.sort = 'actorType' and input.sort_order = 'asc' then a.actor_type end asc,
  case when input.sort = 'actorType' and input.sort_order = 'desc' then a.actor_type end desc,
  case when input.sort = 'event' and input.sort_order = 'asc' then a.event end asc,
  case when input.sort = 'event' and input.sort_order = 'desc' then a.event end desc,
  case when input.sort = 'ipAddress' and input.sort_order = 'asc' then a.ip_address end asc,
  case when input.sort = 'ipAddress' and input.sort_order = 'desc' then a.ip_address end desc,
  case when input.sort = 'targetType' and input.sort_order = 'asc' then a.target_type end asc,
  case when input.sort = 'targetType' and input.sort_order = 'desc' then a.target_type end desc,
  case when input.sort = 'createdAt' and input.sort_order = 'asc' then a.created_at end asc,
  case when input.sort = 'createdAt' and input.sort_order = 'desc' then a.created_at end desc,
  a.id desc
limit :limit::int
offset :offset::int
