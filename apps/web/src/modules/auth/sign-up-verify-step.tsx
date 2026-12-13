import { REGEXP_ONLY_DIGITS } from "input-otp";
import { useEffect, useRef, useState } from "react";
import type { SubmitEvent } from "react";
import { toast } from "sonner";

import { authClient } from "@/lib/auth-client";
import { refreshSession } from "@/modules/auth/helpers";
import { Button } from "@/modules/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/modules/ui/field";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/modules/ui/input-otp";
import { Spinner } from "@/modules/ui/spinner";

interface SignUpVerifyStepProps {
  email: string;
  onBack: () => void;
  onSignInFallback?: () => void;
  onSuccess: () => void;
  password: string;
}

export const SignUpVerifyStep = ({
  email,
  password,
  onSuccess,
  onBack,
  onSignInFallback,
}: SignUpVerifyStepProps) => {
  const [otp, setOtp] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const handleSubmit = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();

    const trimmed = otp.trim();

    if (trimmed.length !== 6) {
      toast.error("Please enter the 6-digit code");

      return;
    }

    setIsLoading(true);

    try {
      const verifyResult = await authClient.emailOtp.verifyEmail({
        email,
        otp: trimmed,
      });

      if (verifyResult.error) {
        toast.error(verifyResult.error.message ?? "Verification failed");
        setOtp("");
        inputRef.current?.focus();
        setIsLoading(false);

        return;
      }

      const signInResult = await authClient.signIn.email({ email, password });

      if (signInResult.error) {
        toast.success("Email verified. Please sign in.");
        (onSignInFallback ?? onBack)();
        setIsLoading(false);

        return;
      }

      await refreshSession();
      toast.success("Welcome!");
      onSuccess();
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Verification failed";

      toast.error(message);
    }

    setIsLoading(false);
  };

  const handleResend = async () => {
    setIsSending(true);
    setOtp("");

    try {
      const { error } = await authClient.emailOtp.sendVerificationOtp({
        email,
        type: "email-verification",
      });

      if (error) {
        toast.error(error.message ?? "Failed to send verification code");
        setIsSending(false);

        return;
      }

      toast.success(`Verification code sent to ${email}`);
    } catch {
      toast.error("Failed to send verification code");
    }

    setIsSending(false);
  };

  return (
    <div className="space-y-6">
      <form onSubmit={handleSubmit}>
        <FieldGroup className="gap-4">
          <Field>
            <FieldLabel htmlFor="otp">Verification code</FieldLabel>
            <InputOTP
              autoComplete="one-time-code"
              disabled={isLoading}
              id="otp"
              maxLength={6}
              onChange={setOtp}
              pattern={REGEXP_ONLY_DIGITS}
              ref={inputRef}
              value={otp}
            >
              <InputOTPGroup>
                <InputOTPSlot index={0} />
                <InputOTPSlot index={1} />
                <InputOTPSlot index={2} />
                <InputOTPSlot index={3} />
                <InputOTPSlot index={4} />
                <InputOTPSlot index={5} />
              </InputOTPGroup>
            </InputOTP>
          </Field>

          <Button
            className="w-full"
            disabled={isLoading || otp.trim().length !== 6}
            type="submit"
          >
            {isLoading ? (
              <>
                <Spinner data-icon="inline-start" />
                Verifying...
              </>
            ) : (
              "Verify email"
            )}
          </Button>

          <Button
            className="w-full"
            disabled={isLoading}
            onClick={onBack}
            type="button"
            variant="ghost"
          >
            Back
          </Button>
        </FieldGroup>
      </form>

      <p className="text-muted-foreground text-center text-sm">
        Didn&apos;t receive the code?{" "}
        <Button
          className="h-auto p-0"
          disabled={isSending}
          onClick={handleResend}
          type="button"
          variant="link"
        >
          {isSending ? "Sending..." : "Resend code"}
        </Button>
      </p>
    </div>
  );
};
