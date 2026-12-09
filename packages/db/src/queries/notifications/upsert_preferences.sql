insert into notification_preferences (
  id,
  user_id,
  type_pattern,
  email_enabled,
  push_enabled
)
with input as (
  select :rows::json('{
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
  }') as payload
)
select
  r.id,
  r.userId,
  r.typePattern,
  r.emailEnabled,
  r.pushEnabled
from input, json_table(input.payload, '$[*]' columns (
  id varchar(255) collate utf8mb4_0900_ai_ci path '$.id',
  userId varchar(255) collate utf8mb4_0900_ai_ci path '$.userId',
  typePattern varchar(100) collate utf8mb4_0900_ai_ci path '$.typePattern',
  emailEnabled tinyint(1) path '$.emailEnabled',
  pushEnabled tinyint(1) path '$.pushEnabled'
)) as r
on duplicate key update
  email_enabled = r.emailEnabled,
  push_enabled = r.pushEnabled
