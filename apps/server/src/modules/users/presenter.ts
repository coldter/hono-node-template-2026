import { toNullableUtcIso, toUtcIso } from "@repo/db/client";
import { userStatusSchema } from "@repo/shared/users";

interface UserSummaryRecord {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  image: string | null;
  status: string;
  roleSlugs: string[];
  createdAt: string;
  updatedAt: string;
}

type UserDetailRecord = UserSummaryRecord & {
  failedLoginAttempts: number;
  lockedUntil: string | null;
  deactivatedAt: string | null;
  deactivatedBy: string | null;
  deactivatedReason: string | null;
};

interface MyAccountRecord {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  image: string | null;
  onboardingCompletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export const toUserSummaryResponse = (user: UserSummaryRecord) => {
  const parsedStatus = userStatusSchema.safeParse(user.status);

  if (!parsedStatus.success) {
    return null;
  }

  return {
    createdAt: toUtcIso(user.createdAt),
    email: user.email,
    emailVerified: user.emailVerified,
    id: user.id,
    image: user.image,
    name: user.name,
    roleSlugs: user.roleSlugs,
    status: parsedStatus.data,
    updatedAt: toUtcIso(user.updatedAt),
  };
};

export const toUserDetailResponse = (user: UserDetailRecord) => {
  const summary = toUserSummaryResponse(user);

  if (!summary) {
    return null;
  }

  return {
    ...summary,
    deactivatedAt: toNullableUtcIso(user.deactivatedAt),
    deactivatedBy: user.deactivatedBy,
    deactivatedReason: user.deactivatedReason,
    failedLoginAttempts: user.failedLoginAttempts,
    lockedUntil: toNullableUtcIso(user.lockedUntil),
  };
};

export const toMyAccountResponse = (user: MyAccountRecord) => ({
  createdAt: toUtcIso(user.createdAt),
  email: user.email,
  emailVerified: user.emailVerified,
  id: user.id,
  image: user.image,
  name: user.name,
  onboardingCompletedAt: toNullableUtcIso(user.onboardingCompletedAt),
  updatedAt: toUtcIso(user.updatedAt),
});
