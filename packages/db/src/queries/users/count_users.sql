with input as (
  select
    f ->> '$.search' as search,
    f ->> '$.status' as status,
    f ->> '$.role' as role
  from (
    select :filters::json('{
      "type": "object",
      "properties": {
        "search": { "type": "string" },
        "status": { "enum": ["active", "inactive", "locked", "deleted"] },
        "role": { "type": "string" }
      },
      "additionalProperties": false
    }') as f
  ) as params
)
select coalesce(cast(count(*) as double), 0) as total
from users u, input
where (input.search is null or u.name like concat('%', input.search, '%') escape '\\' or u.email like concat('%', input.search, '%') escape '\\')
  and (input.status is null or u.status = input.status)
  and (input.role is null or json_contains(u.role_slugs, json_quote(input.role)))
