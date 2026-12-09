import type { UserRow } from "@repo/db/queries/users";
import type { PaginationQuery } from "@repo/shared/pagination";
import type { UserStatus } from "@repo/shared/users";

export interface ListUsersQuery extends Partial<PaginationQuery> {
  role?: string;
  search?: string;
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
