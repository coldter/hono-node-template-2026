import { KeyRound } from "lucide-react";
import { lazy, Suspense, useState } from "react";

import { Button } from "@/modules/ui/button";

import { ContentSection } from "../components/content-section";
import { ProfileInfoForm } from "./profile-info-form";
import { TwoFactorSection } from "./two-factor-section";

const LazyChangePasswordDialog = lazy(async () => {
  const { ChangePasswordDialog } = await import("./change-password-form");

  return { default: ChangePasswordDialog };
});

export const SettingsProfile = () => {
  const [changePasswordOpen, setChangePasswordOpen] = useState(false);
  const [hasOpenedChangePassword, setHasOpenedChangePassword] = useState(false);

  return (
    <ContentSection
      desc="Manage your profile information, password, and security settings."
      title="Profile"
    >
      <>
        <div className="space-y-8">
          <ProfileInfoForm />

          <div className="space-y-4">
            <div>
              <h3 className="text-sm font-medium">Security</h3>
              <p className="text-muted-foreground text-sm">
                Manage your password and additional security settings.
              </p>
            </div>
            <div className="flex items-center justify-between rounded-lg border p-4">
              <div className="space-y-0.5">
                <p className="text-sm leading-none font-medium">Password</p>
                <p className="text-muted-foreground text-sm">
                  Set a new password for your account.
                </p>
              </div>
              <Button
                onClick={() => {
                  setHasOpenedChangePassword(true);
                  setChangePasswordOpen(true);
                }}
                size="sm"
                variant="outline"
              >
                <KeyRound className="size-4" />
                Change password
              </Button>
            </div>
            <TwoFactorSection />
          </div>
        </div>

        {hasOpenedChangePassword && (
          <Suspense fallback={null}>
            <LazyChangePasswordDialog
              onOpenChange={setChangePasswordOpen}
              open={changePasswordOpen}
            />
          </Suspense>
        )}
      </>
    </ContentSection>
  );
};
