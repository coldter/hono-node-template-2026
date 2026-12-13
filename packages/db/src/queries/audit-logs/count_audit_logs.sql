with input as (
  select
    f ->> '$.eventExact' as event_exact,
    f ->> '$.eventPrefix' as event_prefix,
    f ->> '$.actorId' as actor_id,
    f ->> '$.targetId' as target_id,
    f ->> '$.targetType' as target_type,
    cast(f ->> '$.startDate' as datetime(6)) as start_date,
    cast(f ->> '$.endDate' as datetime(6)) as end_date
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
        "endDate": { "type": "string" }
      },
      "additionalProperties": false
    }') as f
  ) as params
)
select coalesce(cast(count(*) as double), 0) as total
from audit_logs a, input
where (input.event_exact is null or a.event = input.event_exact)
  and (input.event_prefix is null or a.event like concat(input.event_prefix, '%') escape '\\')
  and (input.actor_id is null or a.actor_id = input.actor_id)
  and (input.target_id is null or a.target_id = input.target_id)
  and (input.target_type is null or a.target_type = input.target_type)
  and (input.start_date is null or a.created_at >= input.start_date)
  and (input.end_date is null or a.created_at <= input.end_date)
