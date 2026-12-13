import { useState } from "react";
import type { SubmitEvent } from "react";
import { toast } from "sonner";

import { authClient } from "@/lib/auth-client";
import { Button } from "@/modules/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/modules/ui/field";
import { Input } from "@/modules/ui/input";
import { Spinner } from "@/modules/ui/spinner";

interface SignUpFormProps {
  onVerificationRequired: (email: string, password: string) => void;
}

export const SignUpForm = ({ onVerificationRequired }: SignUpFormProps) => {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (!(name && email && password)) {
      toast.error("Please fill in all fields");

      return;
    }

    setIsLoading(true);

    try {
      const result = await authClient.signUp.email({ email, name, password });

      if (result.error) {
        toast.error(result.error.message ?? "Sign up failed");
        setIsLoading(false);

        return;
      }

      toast.success(
        "Account created. Check your email for a verification code."
      );
      onVerificationRequired(email, password);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Sign up failed";
      toast.error(message);
    }

    setIsLoading(false);
  };

  return (
    <form onSubmit={handleSubmit}>
      <FieldGroup className="gap-4">
        <Field>
          <FieldLabel htmlFor="name">Name</FieldLabel>
          <Input
            autoComplete="name"
            disabled={isLoading}
            id="name"
            onChange={(e) => setName(e.target.value)}
            placeholder="Your name"
            required
            value={name}
          />
        </Field>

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

        <Field>
          <FieldLabel htmlFor="password">Password</FieldLabel>
          <Input
            autoComplete="new-password"
            disabled={isLoading}
            id="password"
            minLength={8}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Create a password"
            required
            type="password"
            value={password}
          />
        </Field>

        <Button className="w-full" disabled={isLoading} type="submit">
          {isLoading ? (
            <>
              <Spinner data-icon="inline-start" />
              Creating account...
            </>
          ) : (
            "Create account"
          )}
        </Button>
      </FieldGroup>
    </form>
  );
};
