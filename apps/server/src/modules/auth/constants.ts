export const RATE_LIMIT_CONFIG = {
  global: {
    max: 1000,
    window: 60,
  },
  signIn: {
    max: 100,
    window: 60,
  },
} as const;

export const TWO_FACTOR_CONFIG = {
  emailOtpExpiresIn: 300,
  otpLength: 6,
  twoFactorOtpPeriodMinutes: 3,
} as const;
