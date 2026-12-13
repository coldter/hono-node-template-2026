import { Section, Text } from "@react-email/components";
import { getBrandConfig } from "@repo/shared/brand";

export const EmailLogo = () => {
  const brand = getBrandConfig(process.env);

  return (
    <Section className="mb-8 text-center">
      <div className="inline-block rounded-lg bg-black px-3 py-1">
        <Text className="m-0 text-xl leading-none font-bold tracking-tight text-white">
          {(brand.logoText || brand.appName).toUpperCase()}
        </Text>
      </div>
    </Section>
  );
};
