import { Section, Text } from "@react-email/components";
import { getBrandConfig } from "@repo/shared/brand";

interface EmailLogoProps {
  appName?: string;
}

const brand = getBrandConfig(process.env);

export const EmailLogo = ({ appName = brand.appName }: EmailLogoProps) => (
  <Section className="mb-8">
    <Section className="flex items-center justify-center">
      <div className="rounded-lg bg-black px-3 py-1">
        <Text className="m-0 text-xl leading-none font-bold tracking-tight text-white">
          {appName.toUpperCase()}
        </Text>
      </div>
    </Section>
  </Section>
);
