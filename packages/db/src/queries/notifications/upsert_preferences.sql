with input as (
  select :rows::jsonb('{
    "type": "array",
    "items": {
      "type": "object",
      "properties": {
        "id": { "type": "string" },
        "userId": { "type": "string" },
        "typePattern": { "type": "string" },
        "emailEnabled": { "type": "boolean" },
        "pushEnabled": { "type": "boolean" }
      },
      "required": ["id", "userId", "typePattern", "emailEnabled", "pushEnabled"],
      "additionalProperties": false
    }
  }') as rows
)
insert into notification_preferences (
  id,
  user_id,
  type_pattern,
  email_enabled,
  push_enabled
)
select
  r.id,
  r."userId",
  r."typePattern",
  r."emailEnabled",
  r."pushEnabled"
from input, jsonb_to_recordset(input.rows) as r(
  id varchar(255),
  "userId" varchar(255),
  "typePattern" varchar(100),
  "emailEnabled" boolean,
  "pushEnabled" boolean
)
on conflict (user_id, type_pattern)
do update set
  email_enabled = excluded.email_enabled,
  push_enabled = excluded.push_enabled
