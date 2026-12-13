import {
  createFileRoute,
  Link,
  redirect,
  useNavigate,
} from "@tanstack/react-router";
import { lazy, Suspense, useState } from "react";

import { Logo } from "@/assets/logo";
import { AuthStepTransition } from "@/modules/auth/auth-step-transition";
import { LoginLeftPanel } from "@/modules/auth/login-left-panel";
import { SignUpForm } from "@/modules/auth/sign-up-form";
import { Skeleton } from "@/modules/ui/skeleton";
import { sessionQueryOptions } from "@/query/session-query";
import { useAlertStore } from "@/store/alert";

const LazySignUpVerifyStep = lazy(async () => {
  const { SignUpVerifyStep } =
    await import("@/modules/auth/sign-up-verify-step");

  return { default: SignUpVerifyStep };
});

const signupEnabled = import.meta.env.VITE_ENABLE_SIGNUP === "true";

type SignupStep = "form" | "verify";

const RouteComponent = () => {
  const navigate = useNavigate();
  const [step, setStep] = useState<SignupStep>("form");
  const [credentials, setCredentials] = useState({ email: "", password: "" });

  return (
    <main className="grid min-h-screen md:grid-cols-2">
      <div className="hidden md:block">
        <LoginLeftPanel />
      </div>
      <div className="bg-background flex w-full items-center justify-center px-4">
        <div className="w-full max-w-md space-y-8 text-left">
          <Logo className="mb-8 size-12 md:hidden" />

          <AuthStepTransition step={step}>
            {step === "form" && (
              <div className="space-y-8">
                <div>
                  <h1 className="text-foreground mb-2 text-3xl font-bold">
                    Create your account
                  </h1>
                  <p className="text-muted-foreground">
                    Already have an account?{" "}
                    <Link className="text-primary underline" to="/login">
                      Sign in
                    </Link>
                  </p>
                </div>
                <SignUpForm
                  onVerificationRequired={(email, password) => {
                    setCredentials({ email, password });
                    setStep("verify");
                  }}
                />
              </div>
            )}

            {step === "verify" && (
              <div className="space-y-8">
                <div>
                  <h1 className="text-foreground mb-2 text-3xl font-bold">
                    Verify your email
                  </h1>
                  <p className="text-muted-foreground">
                    We sent a verification code to {credentials.email}.
                  </p>
                </div>
                <Suspense fallback={<Skeleton className="h-64 w-full" />}>
                  <LazySignUpVerifyStep
                    email={credentials.email}
                    onBack={() => setStep("form")}
                    onSignInFallback={() => navigate({ to: "/login" })}
                    onSuccess={() => {
                      useAlertStore.getState().clearDownAlert();
                      void navigate({ replace: true, to: "/dashboard" });
                    }}
                    password={credentials.password}
                  />
                </Suspense>
              </div>
            )}
          </AuthStepTransition>
        </div>
      </div>
    </main>
  );
};

export const Route = createFileRoute("/signup")({
  beforeLoad: async ({ context }) => {
    if (!signupEnabled) {
      throw redirect({ to: "/login" });
    }

    const session = await context.queryClient
      .fetchQuery(sessionQueryOptions)
      .catch(() => null);

    if (session) {
      throw redirect({ to: "/dashboard" });
    }
  },
  component: RouteComponent,
});
