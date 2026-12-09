import { Hr, Link, Section, Text } from "@react-email/components";
import { getBrandConfig } from "@repo/shared/brand";

const brand = getBrandConfig(process.env);
const currentYear = new Date().getFullYear();
const DEFAULT_COMPANY_ADDRESS = "123 Street Address, City, State 12345";

export const EmailFooter = () => (
  <Section className="mt-8">
    <Hr className="mb-6 border-slate-200" />
    <Text className="mb-2 text-center text-[12px] leading-relaxed text-slate-500">
      Questions? We&apos;re here to help. Contact us at{" "}
      <Link
        className="text-blue-600 underline"
        href={`mailto:${brand.supportEmail}`}
      >
        {brand.supportEmail}
      </Link>
    </Text>
    <Text className="m-0 text-center text-[12px] font-semibold tracking-wider text-slate-400 uppercase">
      &copy; {currentYear} {brand.companyName}
    </Text>
    <Text className="m-0 mt-1 text-center text-[12px] text-slate-400">
      {DEFAULT_COMPANY_ADDRESS}
    </Text>
  </Section>
);
