import { useState } from "react";
import type { SubmitEvent } from "react";
import { toast } from "sonner";

import { authClient } from "@/lib/auth-client";
import { refreshSession } from "@/modules/auth/helpers";
import { Button } from "@/modules/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/modules/ui/field";
import { Input } from "@/modules/ui/input";
import { Spinner } from "@/modules/ui/spinner";

interface SignInFormProps {
  initialEmail?: string;
  onSuccess?: () => void;
  onTwoFactorRequired?: (email: string) => void;
  showEmailField?: boolean;
}

export const SignInForm = ({
  onSuccess,
  onTwoFactorRequired,
  initialEmail = "",
  showEmailField = true,
}: SignInFormProps) => {
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (!(email && password)) {
      toast.error("Please enter email and password");

      return;
    }

    setIsLoading(true);

    try {
      const result = await authClient.signIn.email({
        email,
        password,
      });

      if (result.error) {
        toast.error(result.error.message ?? "Sign in failed");
        setPassword("");
        setIsLoading(false);

        return;
      }

      if (
        result.data &&
        "twoFactorRedirect" in result.data &&
        result.data.twoFactorRedirect
      ) {
        onTwoFactorRequired?.(email);
        setIsLoading(false);

        return;
      }

      await refreshSession();
      toast.success("Signed in successfully");
      onSuccess?.();
    } catch (error) {
      const message = error instanceof Error ? error.message : "Sign in failed";
      toast.error(message);
      setPassword("");
    }

    setIsLoading(false);
  };

  return (
    <form onSubmit={handleSubmit}>
      <FieldGroup className="gap-4">
        {showEmailField && (
          <Field>
            <FieldLabel htmlFor="email">Email</FieldLabel>
            <Input
              autoComplete="email"
              disabled={isLoading}
              id="email"
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              required
              type="email"
              value={email}
            />
          </Field>
        )}

        <Field>
          <FieldLabel htmlFor="password">Password</FieldLabel>
          <Input
            autoComplete="current-password"
            disabled={isLoading}
            id="password"
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter your password"
            required
            type="password"
            value={password}
          />
        </Field>

        <Button className="w-full" disabled={isLoading} type="submit">
          {isLoading ? (
            <>
              <Spinner data-icon="inline-start" />
              Signing in...
            </>
          ) : (
            "Sign in"
          )}
        </Button>
      </FieldGroup>
    </form>
  );
};
