insert into audit_logs (
  id,
  event,
  actor_id,
  actor_type,
  target_id,
  target_type,
  ip_address,
  user_agent,
  metadata,
  created_at
)
with input as (
  select :rows::json('{
    "type": "array",
    "items": {
      "type": "object",
      "properties": {
        "id": { "type": "string" },
        "event": { "type": "string" },
        "actorId": { "type": ["string", "null"] },
        "actorType": { "enum": ["user", "system", "api"] },
        "targetId": { "type": ["string", "null"] },
        "targetType": { "enum": ["user", "role", "session", null] },
        "ipAddress": { "type": ["string", "null"] },
        "userAgent": { "type": ["string", "null"] },
        "metadata": { "type": ["object", "null"] },
        "createdAt": { "type": "string" }
      },
      "required": ["id", "event", "actorType", "createdAt"],
      "additionalProperties": false
    }
  }') as payload
)
select
  r.id,
  r.event,
  r.actorId,
  r.actorType,
  r.targetId,
  r.targetType,
  r.ipAddress,
  r.userAgent,
  r.metadata,
  r.createdAt
from input, json_table(input.payload, '$[*]' columns (
  id varchar(255) collate utf8mb4_0900_ai_ci path '$.id',
  event varchar(255) collate utf8mb4_0900_ai_ci path '$.event',
  actorId varchar(255) collate utf8mb4_0900_ai_ci path '$.actorId',
  actorType enum('user', 'system', 'api') collate utf8mb4_0900_ai_ci path '$.actorType',
  targetId varchar(255) collate utf8mb4_0900_ai_ci path '$.targetId',
  targetType enum('user', 'role', 'session') collate utf8mb4_0900_ai_ci path '$.targetType',
  ipAddress varchar(255) collate utf8mb4_0900_ai_ci path '$.ipAddress',
  userAgent text collate utf8mb4_0900_ai_ci path '$.userAgent',
  metadata json path '$.metadata',
  createdAt datetime(6) path '$.createdAt'
)) as r
