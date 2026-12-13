import { z } from "zod";

export const USER_STATUS = {
  ACTIVE: "active",
  DELETED: "deleted",
  INACTIVE: "inactive",
  LOCKED: "locked",
} as const;

export type UserStatus = (typeof USER_STATUS)[keyof typeof USER_STATUS];

export const USER_STATUS_VALUES: readonly UserStatus[] =
  Object.values(USER_STATUS);

const USER_STATUS_SET: ReadonlySet<string> = new Set<string>(
  USER_STATUS_VALUES
);

export const isUserStatus = (value: string): value is UserStatus =>
  USER_STATUS_SET.has(value);

export const userStatusSchema = z.enum(USER_STATUS_VALUES);
