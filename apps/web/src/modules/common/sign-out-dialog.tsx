import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";

import { signOutAndReset } from "@/modules/auth/helpers";
import { ConfirmDialog } from "@/modules/common/confirm-dialog";

interface SignOutDialogProps {
  onOpenChange: (open: boolean) => void;
  open: boolean;
}

export const SignOutDialog = ({ open, onOpenChange }: SignOutDialogProps) => {
  const navigate = useNavigate();
  const [isLoading, setIsLoading] = useState(false);

  const handleSignOut = async () => {
    setIsLoading(true);

    let ok = false;

    try {
      ok = await signOutAndReset(async () => {
        onOpenChange(false);
        await navigate({ replace: true, to: "/login" });
      });
    } catch {
      ok = false;
    }

    setIsLoading(false);

    if (!ok) {
      toast.error("Failed to sign out. Please try again.");
    }
  };

  return (
    <ConfirmDialog
      className="sm:max-w-sm"
      confirmText="Sign out"
      desc="Are you sure you want to sign out? You will need to sign in again to access your account."
      destructive
      handleConfirm={handleSignOut}
      isLoading={isLoading}
      onOpenChange={onOpenChange}
      open={open}
      title="Sign out"
    />
  );
};
