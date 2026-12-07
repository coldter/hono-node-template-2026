with input as (
  select
    f ->> 'search' as search,
    f ->> 'status' as status,
    f ->> 'role' as role
  from (
    select :filters::jsonb('{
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
select count(*)::int as total
from users u, input
where (input.search is null or u.name ilike '%' || input.search || '%' or u.email ilike '%' || input.search || '%')
  and (input.status is null or u.status = input.status)
  and (input.role is null or u.role_slugs @> array[input.role])
