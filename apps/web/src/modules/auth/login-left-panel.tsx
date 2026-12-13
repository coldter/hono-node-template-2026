import { ShieldCheck } from "lucide-react";

import { Logo } from "@/assets/logo";
import { brand } from "@/lib/brand";

export const LoginLeftPanel = () => (
  <div className="bg-muted/40 border-border flex h-full min-h-screen flex-col justify-between border-e p-10">
    <div className="flex items-center gap-3">
      <Logo className="size-8" />
      <span className="text-lg font-semibold tracking-tight">
        {brand.appName}
      </span>
    </div>

    <div className="max-w-md space-y-4">
      <div className="bg-primary/10 text-primary inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-medium">
        <ShieldCheck className="size-3.5" />
        Secure Workspace
      </div>
      <h2 className="text-foreground text-3xl font-bold tracking-tight">
        Manage users, roles, and audit activity from one place.
      </h2>
      <p className="text-muted-foreground text-sm leading-relaxed">
        Sign in with your account credentials to access your dashboard, review
        system activity, and configure preferences.
      </p>
    </div>

    <p className="text-muted-foreground text-xs">{brand.companyName}</p>
  </div>
);
