import {
  createFileRoute,
  Link,
  redirect,
  useRouter,
} from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";

import { Logo } from "@/assets/logo";
import {
  AuthStepTransition,
  SignInForm,
  SignInPasswordStep,
  TwoFactorVerifyStep,
  WelcomeBackCard,
} from "@/modules/auth";
import { sanitizeRedirectPath } from "@/modules/auth/helpers";
import { LoginLeftPanel } from "@/modules/auth/login-left-panel";
import { Skeleton } from "@/modules/ui/skeleton";
import { sessionQueryOptions } from "@/query/session-query";
import { useAlertStore } from "@/store/alert";
import { useLastUserStore } from "@/store/last-user";

type LoginStep = "welcome" | "password" | "fresh" | "verify-otp";

const RouteComponent = () => {
  const router = useRouter();
  const { redirect: redirectTo } = Route.useSearch();
  const { clearLastUser, lastUser } = useLastUserStore();

  const [step, setStep] = useState<LoginStep>(() =>
    lastUser ? "welcome" : "fresh"
  );

  const [twoFactorEmail, setTwoFactorEmail] = useState("");

  const handleSuccess = () => {
    useAlertStore.getState().clearDownAlert();
    const safeTarget = sanitizeRedirectPath(redirectTo);
    void router.navigate({ href: safeTarget, replace: true });
  };

  const handleTwoFactorRequired = (email: string) => {
    setTwoFactorEmail(email);
    setStep("verify-otp");
  };

  const handleSwitchAccount = () => {
    clearLastUser();
    setStep("fresh");
  };

  return (
    <main className="grid min-h-screen md:grid-cols-2">
      <div className="hidden md:block">
        <LoginLeftPanel />
      </div>
      <div className="bg-background flex w-full items-center justify-center px-4">
        <div className="w-full max-w-md space-y-8 text-left">
          <Logo className="mb-8 size-12 md:hidden" />

          <AuthStepTransition step={step}>
            {step === "welcome" && lastUser && (
              <WelcomeBackCard
                onContinue={() => setStep("password")}
                onSwitchAccount={handleSwitchAccount}
                user={lastUser}
              />
            )}

            {step === "password" && lastUser && (
              <SignInPasswordStep
                onBack={() => setStep("welcome")}
                onSuccess={handleSuccess}
                onTwoFactorRequired={handleTwoFactorRequired}
                user={lastUser}
              />
            )}

            {step === "fresh" && (
              <div className="space-y-8">
                <div>
                  <h1 className="text-foreground mb-2 text-3xl font-bold">
                    Sign in
                  </h1>
                  <p className="text-muted-foreground">
                    Welcome! Enter your credentials to continue.
                  </p>
                </div>
                <SignInForm
                  onSuccess={handleSuccess}
                  onTwoFactorRequired={handleTwoFactorRequired}
                />
                {import.meta.env.VITE_ENABLE_SIGNUP === "true" && (
                  <p className="text-muted-foreground text-sm">
                    No account?{" "}
                    <Link className="text-primary underline" to="/signup">
                      Create one
                    </Link>
                  </p>
                )}
              </div>
            )}

            {step === "verify-otp" && (
              <TwoFactorVerifyStep
                email={twoFactorEmail}
                onBack={() => setStep(lastUser ? "password" : "fresh")}
                onSuccess={handleSuccess}
              />
            )}
          </AuthStepTransition>
        </div>
      </div>
    </main>
  );
};

export const Route = createFileRoute("/login")({
  beforeLoad: async ({ context, search }) => {
    const session = await context.queryClient
      .fetchQuery(sessionQueryOptions)
      .catch(() => null);

    if (session) {
      throw redirect({ href: sanitizeRedirectPath(search.redirect) });
    }
  },
  component: RouteComponent,
  pendingComponent: () => <Skeleton className="h-full w-full" />,
  validateSearch: z.object({
    redirect: z.string().optional(),
  }),
});
