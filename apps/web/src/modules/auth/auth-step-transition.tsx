import type { ReactNode } from "react";

interface AuthStepTransitionProps {
  children: ReactNode;
  step: string;
}

export const AuthStepTransition = ({
  children,
  step,
}: AuthStepTransitionProps) => (
  <div className="animate-in fade-in w-full duration-150" key={step}>
    {children}
  </div>
);
