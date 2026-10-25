import { Button, Heading, Section, Text } from "@react-email/components";

import { BaseLayout } from "../components/base-layout";

interface WelcomeEmailProps {
  loginUrl: string;
  userName: string;
}

export const WelcomeEmail = ({ userName, loginUrl }: WelcomeEmailProps) => {
  const safeUserName = userName.slice(0, 100);

  return (
    <BaseLayout previewText="Welcome aboard! Your account is ready.">
      <Section>
        <Heading className="m-0 mb-6 text-center text-[28px] leading-tight font-bold text-slate-900">
          Welcome, {safeUserName}!
        </Heading>
        <Text className="m-0 mb-6 text-[16px] leading-relaxed text-slate-600">
          We&apos;re thrilled to have you here. Your account is fully set up and
          ready to go. Dive in and start exploring your new dashboard today.
        </Text>
        <Section className="mb-8 text-center">
          <Button
            className="bg-brand-primary inline-block rounded-lg px-10 py-4 text-center text-[16px] font-bold text-white no-underline shadow-lg"
            href={loginUrl}
          >
            Get Started
          </Button>
        </Section>
      </Section>
    </BaseLayout>
  );
};

WelcomeEmail.PreviewProps = {
  loginUrl: "https://example.com/login",
  userName: "Ada",
} satisfies WelcomeEmailProps;
