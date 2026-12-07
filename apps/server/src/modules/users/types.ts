import type { UserRow } from "@repo/db/queries/users";

import type { USER_STATUS } from "./constants";

export type UserStatus = (typeof USER_STATUS)[keyof typeof USER_STATUS];

export interface ListUsersQuery {
  order?: "asc" | "desc";
  page?: number;
  perPage?: number;
  role?: string;
  search?: string;
  sort?: string;
  status?: UserStatus;
}

export interface CreateUserInput {
  email: string;
  name: string;
  password: string;
  roleSlugs: string[];
}

export interface UpdateUserInput {
  name?: string;
}

export interface UpdateUserRolesInput {
  roleSlugs: string[];
}

export type UserRecord = UserRow;
