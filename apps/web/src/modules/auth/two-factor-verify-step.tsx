import { REGEXP_ONLY_DIGITS } from "input-otp";
import { ChevronLeft, ShieldCheck } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { SubmitEvent } from "react";
import { toast } from "sonner";

import { authClient } from "@/lib/auth-client";
import { refreshSession } from "@/modules/auth/helpers";
import { Button } from "@/modules/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/modules/ui/field";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/modules/ui/input-otp";
import { Spinner } from "@/modules/ui/spinner";

interface TwoFactorVerifyStepProps {
  email: string;
  onBack: () => void;
  onSuccess: () => void;
}

export const TwoFactorVerifyStep = ({
  email,
  onBack,
  onSuccess,
}: TwoFactorVerifyStepProps) => {
  const [code, setCode] = useState("");
  const [isVerifying, setIsVerifying] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const hasSentInitial = useRef(false);

  const sendOtp = useCallback(async () => {
    setIsSending(true);

    try {
      const { error } = await authClient.twoFactor.sendOtp();

      if (error) {
        toast.error(error.message || "Failed to send verification code");
        setIsSending(false);

        return;
      }

      toast.success(`Verification code sent to ${email}`);
    } catch {
      toast.error("Failed to send verification code");
    }

    setIsSending(false);
  }, [email]);

  useEffect(() => {
    inputRef.current?.focus();

    if (!hasSentInitial.current) {
      hasSentInitial.current = true;
      sendOtp();
    }
  }, [sendOtp]);

  const handleSubmit = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();

    const trimmed = code.trim();

    if (trimmed.length !== 6) {
      toast.error("Please enter the 6-digit code");

      return;
    }

    setIsVerifying(true);

    try {
      const { error } = await authClient.twoFactor.verifyOtp({
        code: trimmed,
      });

      if (error) {
        toast.error(error.message || "Invalid verification code");
        setCode("");
        inputRef.current?.focus();
        setIsVerifying(false);

        return;
      }

      await refreshSession();
      toast.success("Signed in successfully");
      onSuccess();
    } catch {
      toast.error("Verification failed");
      setCode("");
      inputRef.current?.focus();
    }

    setIsVerifying(false);
  };

  const handleResend = () => {
    setCode("");
    sendOtp();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center">
        <Button
          aria-label="Go back"
          className="rounded-full"
          onClick={onBack}
          size="icon-lg"
          type="button"
          variant="outline"
        >
          <ChevronLeft />
        </Button>
      </div>

      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <ShieldCheck className="text-primary size-6" />
          <h1 className="text-foreground text-2xl font-bold">
            Two-factor authentication
          </h1>
        </div>
        <p className="text-muted-foreground text-sm">
          A 6-digit verification code has been sent to{" "}
          <span className="text-foreground font-medium">{email}</span>. Enter it
          below to complete sign-in.
        </p>
      </div>

      <form onSubmit={handleSubmit}>
        <FieldGroup className="gap-4">
          <Field>
            <FieldLabel htmlFor="otp-code">Verification code</FieldLabel>
            <InputOTP
              autoComplete="one-time-code"
              disabled={isVerifying}
              id="otp-code"
              maxLength={6}
              onChange={setCode}
              pattern={REGEXP_ONLY_DIGITS}
              ref={inputRef}
              value={code}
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
            disabled={isVerifying || code.trim().length !== 6}
            type="submit"
          >
            {isVerifying ? (
              <>
                <Spinner data-icon="inline-start" />
                Verifying...
              </>
            ) : (
              "Verify and sign in"
            )}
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
