import { userStatusSchema } from "./constants";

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
    createdAt: user.createdAt,
    email: user.email,
    emailVerified: user.emailVerified,
    id: user.id,
    image: user.image,
    name: user.name,
    roleSlugs: user.roleSlugs,
    status: parsedStatus.data,
    updatedAt: user.updatedAt,
  };
};

export const toUserDetailResponse = (user: UserDetailRecord) => {
  const parsedStatus = userStatusSchema.safeParse(user.status);

  if (!parsedStatus.success) {
    return null;
  }

  return {
    createdAt: user.createdAt,
    deactivatedAt: user.deactivatedAt,
    deactivatedBy: user.deactivatedBy,
    deactivatedReason: user.deactivatedReason,
    email: user.email,
    emailVerified: user.emailVerified,
    failedLoginAttempts: user.failedLoginAttempts,
    id: user.id,
    image: user.image,
    lockedUntil: user.lockedUntil,
    name: user.name,
    roleSlugs: user.roleSlugs,
    status: parsedStatus.data,
    updatedAt: user.updatedAt,
  };
};

export const toMyAccountResponse = (user: MyAccountRecord) => ({
  createdAt: user.createdAt,
  email: user.email,
  emailVerified: user.emailVerified,
  id: user.id,
  image: user.image,
  name: user.name,
  onboardingCompletedAt: user.onboardingCompletedAt,
  updatedAt: user.updatedAt,
});
