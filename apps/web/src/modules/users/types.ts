import type { GetUserResponse, ListUsersResponse } from "@/api.gen/types.gen";

export { USER_STATUS_CONFIG } from "@repo/shared/users";

export type User = ListUsersResponse["data"][number];

export type UserDetail = GetUserResponse["user"];

export type UserStatus = "active" | "inactive" | "locked";

export const isUserStatus = (value: string): value is UserStatus =>
  value === "active" || value === "inactive" || value === "locked";
