import { useState } from "react";

import { useAuthorization } from "@/hooks/use-authorization";

import { useActivateUserMutation, useUnlockUserMutation } from "../query";
import type { UserStatus } from "../types";

interface UseUserDetailActionsParams {
  status: UserStatus | undefined;
  userId: string | undefined;
}

export const useUserDetailActions = ({
  userId,
  status,
}: UseUserDetailActionsParams) => {
  const { can } = useAuthorization();

  const [showEditDialog, setShowEditDialog] = useState(false);
  const [showRolesDialog, setShowRolesDialog] = useState(false);
  const [showDeactivateDialog, setShowDeactivateDialog] = useState(false);

  const activateMutation = useActivateUserMutation();
  const unlockMutation = useUnlockUserMutation();

  const target = userId ? { id: userId } : undefined;

  const canEditProfile = Boolean(target && can("user", "update", target));
  const canManageRoles = Boolean(target && can("user", "assign-roles", target));

  const canDeactivate = Boolean(
    target && status === "active" && can("user", "deactivate", target)
  );

  const canActivate = Boolean(
    userId && status === "inactive" && can("user", "activate")
  );

  const canUnlock = Boolean(
    userId && status === "locked" && can("user", "unlock")
  );

  const handleActivate = () => {
    if (!userId) {
      throw new Error("Cannot activate user without a user ID");
    }

    activateMutation.mutate(userId);
  };

  const handleUnlock = () => {
    if (!userId) {
      throw new Error("Cannot unlock user without a user ID");
    }

    unlockMutation.mutate(userId);
  };

  return {
    activateMutation,
    canActivate,
    canDeactivate,
    canEditProfile,
    canManageRoles,
    canUnlock,
    handleActivate,
    handleUnlock,
    setShowDeactivateDialog,
    setShowEditDialog,
    setShowRolesDialog,
    showDeactivateDialog,
    showEditDialog,
    showRolesDialog,
    unlockMutation,
  };
};
