with input as (
  select
    f ->> '$.search' as search,
    f ->> '$.status' as status,
    f ->> '$.role' as role,
    coalesce(f ->> '$.sort', 'createdAt') as sort,
    coalesce(f ->> '$.order', 'desc') as sort_order
  from (
    select :filters::json('{
      "type": "object",
      "properties": {
        "search": { "type": "string" },
        "status": { "enum": ["active", "inactive", "locked", "deleted"] },
        "role": { "type": "string" },
        "sort": { "enum": ["name", "email", "status", "createdAt", "updatedAt"] },
        "order": { "enum": ["asc", "desc"] }
      },
      "additionalProperties": false
    }') as f
  ) as params
)
select
  u.id,
  u.name,
  u.email,
  u.email_verified as emailVerified,
  u.image,
  u.status,
  u.role_slugs as roleSlugs,
  u.created_at as createdAt,
  u.updated_at as updatedAt
from users u, input
where (input.search is null or u.name like concat('%', input.search, '%') escape '\\' or u.email like concat('%', input.search, '%') escape '\\')
  and (input.status is null or u.status = input.status)
  and (input.role is null or json_contains(u.role_slugs, json_quote(input.role)))
order by
  case when input.sort = 'name' and input.sort_order = 'asc' then u.name end asc,
  case when input.sort = 'name' and input.sort_order = 'desc' then u.name end desc,
  case when input.sort = 'email' and input.sort_order = 'asc' then u.email end asc,
  case when input.sort = 'email' and input.sort_order = 'desc' then u.email end desc,
  case when input.sort = 'status' and input.sort_order = 'asc' then u.status end asc,
  case when input.sort = 'status' and input.sort_order = 'desc' then u.status end desc,
  case when input.sort = 'updatedAt' and input.sort_order = 'asc' then u.updated_at end asc,
  case when input.sort = 'updatedAt' and input.sort_order = 'desc' then u.updated_at end desc,
  case when input.sort = 'createdAt' and input.sort_order = 'asc' then u.created_at end asc,
  case when input.sort = 'createdAt' and input.sort_order = 'desc' then u.created_at end desc,
  u.id desc
limit :limit::int
offset :offset::int
