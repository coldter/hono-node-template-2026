# `@repo/shared`

Cross-app domain types, constants, brand config, pagination helpers, and application authorization policies shared by `apps/server`, `apps/web`, and `packages/email`.

## Exports

- `./authorization` — `authorization`, `buildActor`, `AppActor`, `AppPermission`, `AppUntargetedPermission`
- `./roles` — `SYSTEM_ROLES`, `SYSTEM_ROLE_SLUGS`, `SystemRoleSlug`, `isSystemRole`
- `./users` — `USER_STATUS`, `USER_STATUS_VALUES`, `UserStatus`, `isUserStatus`, `userStatusSchema`
- `./audit` — `ACTOR_TYPE_VALUES`, `TARGET_TYPES`, `TARGET_TYPE_VALUES`, `AUDIT_EVENTS`, `AUDIT_EVENT_KEYS`, `AuditEventKey`, `AuditLogMetadata`
- `./pagination` — `PAGINATION_DEFAULTS`, `paginationQuerySchema`, `createPaginatedResponseSchema`, `getPaginationParams`, `createSortValidator`, `createPaginatedResponse`
- `./brand` — `BRAND_DEFAULTS`, `BrandConfig`, `getBrandConfig`
