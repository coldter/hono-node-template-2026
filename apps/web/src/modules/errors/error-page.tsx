import { useNavigate, useRouter } from "@tanstack/react-router";
import { ArrowLeft, Home } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";
import { Button } from "@/modules/ui/button";

interface ErrorPageProps {
  actions?: ReactNode;
  className?: string;
  codeLabel?: string;
  description: string;
  footer?: string;
  icon: ReactNode;
  iconWrapperClassName: string;
  minimal?: boolean;
  title: string;
}

const DefaultErrorActions = () => {
  const navigate = useNavigate();
  const { history } = useRouter();

  return (
    <>
      <Button onClick={() => history.go(-1)} variant="outline">
        <ArrowLeft className="mr-2 h-4 w-4" />
        Go Back
      </Button>
      <Button onClick={() => navigate({ to: "/" })}>
        <Home className="mr-2 h-4 w-4" />
        Back to Home
      </Button>
    </>
  );
};

export const ErrorPage = ({
  actions,
  className,
  codeLabel,
  description,
  footer,
  icon,
  iconWrapperClassName,
  minimal = false,
  title,
}: ErrorPageProps) => (
  <div
    className={cn("flex h-svh w-full items-center justify-center", className)}
  >
    <div className="flex flex-col items-center gap-6 px-4 text-center">
      {!minimal && (
        <div
          className={cn(
            "flex h-20 w-20 items-center justify-center rounded-full",
            iconWrapperClassName
          )}
        >
          {icon}
        </div>
      )}

      <div className="space-y-2">
        <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
        <p className="text-muted-foreground max-w-md">{description}</p>
      </div>

      {!minimal && (
        <>
          {codeLabel && (
            <p className="text-muted-foreground text-sm">{codeLabel}</p>
          )}

          <div className="flex flex-wrap items-center justify-center gap-3">
            {actions ?? <DefaultErrorActions />}
          </div>

          {footer && <p className="text-muted-foreground text-sm">{footer}</p>}
        </>
      )}
    </div>
  </div>
);
