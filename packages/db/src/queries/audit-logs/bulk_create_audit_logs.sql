with input as (
  select :rows::jsonb('{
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
  }') as rows
)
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
select
  r.id,
  r.event,
  r."actorId",
  r."actorType",
  r."targetId",
  r."targetType",
  r."ipAddress",
  r."userAgent",
  r.metadata,
  r."createdAt"
from input, jsonb_to_recordset(input.rows) as r(
  id varchar(255),
  event text,
  "actorId" varchar(255),
  "actorType" text,
  "targetId" varchar(255),
  "targetType" text,
  "ipAddress" text,
  "userAgent" text,
  metadata jsonb,
  "createdAt" timestamptz
)
