import type { UserStatus } from "@repo/shared/users";

import type { GetUserResponse, ListUsersResponse } from "@/api.gen/types.gen";

export type { UserStatus } from "@repo/shared/users";

export type User = ListUsersResponse["data"][number];

export type UserDetail = GetUserResponse["user"];

export const USER_STATUS_CONFIG: Record<
  UserStatus,
  {
    className: string;
    label: string;
    variant: "default" | "destructive" | "outline" | "secondary";
  }
> = {
  active: {
    className:
      "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/20",
    label: "Active",
    variant: "outline",
  },
  deleted: {
    className:
      "bg-slate-500/15 text-slate-700 dark:text-slate-400 border-slate-500/20",
    label: "Deleted",
    variant: "outline",
  },
  inactive: {
    className:
      "bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/20",
    label: "Inactive",
    variant: "secondary",
  },
  locked: {
    className: "bg-red-500/15 text-red-700 dark:text-red-400 border-red-500/20",
    label: "Locked",
    variant: "destructive",
  },
};

export const isUserStatus = (value: string): value is UserStatus =>
  Object.hasOwn(USER_STATUS_CONFIG, value);
