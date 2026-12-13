export interface BrandConfig {
  readonly appName: string;
  readonly companyAddress?: string;
  readonly companyName: string;
  readonly logoText: string;
  readonly primaryColor: string;
  readonly supportEmail: string;
}

export const BRAND_DEFAULTS = {
  appName: "App",
  companyName: "Acme Inc.",
  logoText: "App",
  primaryColor: "#2563eb",
  supportEmail: "support@example.com",
} as const satisfies Readonly<BrandConfig>;

type EnvSource = Record<string, string | undefined>;

const nonEmpty = (value: string | undefined): string | undefined => {
  const trimmed = value?.trim();

  return trimmed || undefined;
};

export const getBrandConfig = (env: EnvSource): BrandConfig => {
  const companyAddress =
    nonEmpty(env.COMPANY_ADDRESS) ?? nonEmpty(env.VITE_COMPANY_ADDRESS);

  return {
    appName:
      nonEmpty(env.APP_NAME) ??
      nonEmpty(env.VITE_APP_NAME) ??
      BRAND_DEFAULTS.appName,
    ...(companyAddress ? { companyAddress } : {}),
    companyName:
      nonEmpty(env.COMPANY_NAME) ??
      nonEmpty(env.VITE_COMPANY_NAME) ??
      BRAND_DEFAULTS.companyName,
    logoText:
      nonEmpty(env.LOGO_TEXT) ??
      nonEmpty(env.VITE_LOGO_TEXT) ??
      BRAND_DEFAULTS.logoText,
    primaryColor:
      nonEmpty(env.BRAND_PRIMARY_COLOR) ??
      nonEmpty(env.VITE_BRAND_PRIMARY_COLOR) ??
      BRAND_DEFAULTS.primaryColor,
    supportEmail:
      nonEmpty(env.SUPPORT_EMAIL) ??
      nonEmpty(env.VITE_SUPPORT_EMAIL) ??
      BRAND_DEFAULTS.supportEmail,
  };
};
