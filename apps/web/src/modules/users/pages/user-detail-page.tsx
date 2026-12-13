import { Link, useParams } from "@tanstack/react-router";
import { format } from "date-fns";
import {
  ArrowLeft,
  Calendar,
  Clock,
  Lock,
  Mail,
  Shield,
  ShieldCheck,
  Unlock,
  UserCog,
  User as UserIcon,
  UserX,
} from "lucide-react";

import { ApiError } from "@/lib/api";
import { getInitials } from "@/lib/utils";
import { Main } from "@/modules/layout/main";
import { Avatar, AvatarFallback, AvatarImage } from "@/modules/ui/avatar";
import { Badge } from "@/modules/ui/badge";
import { Button } from "@/modules/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/modules/ui/card";
import { Separator } from "@/modules/ui/separator";
import { Skeleton } from "@/modules/ui/skeleton";

import { UserRoleBadges } from "../components/user-role-badges";
import { UserStatusBadge } from "../components/user-status-badge";
import { DeactivateDialog } from "../dialogs/deactivate-dialog";
import { EditUserDialog } from "../dialogs/edit-user-dialog";
import { RoleAssignmentDialog } from "../dialogs/role-assignment-dialog";
import { useUserQuery } from "../query";
import { isUserStatus } from "../types";
import { useUserDetailActions } from "./use-user-detail-actions";

const UserDetailSkeleton = () => (
  <Main className="space-y-6">
    <div className="flex items-center gap-4">
      <Skeleton className="h-10 w-10" />
      <Skeleton className="h-8 w-48" />
    </div>
    <div className="grid gap-6 md:grid-cols-3">
      <Card>
        <CardContent className="pt-6">
          <div className="flex flex-col items-center space-y-4">
            <Skeleton className="h-24 w-24 rounded-full" />
            <Skeleton className="h-6 w-32" />
            <Skeleton className="h-4 w-48" />
          </div>
        </CardContent>
      </Card>
      <div className="space-y-6 md:col-span-2">
        <Card>
          <CardContent className="space-y-4 pt-6">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-4 w-1/2" />
          </CardContent>
        </Card>
      </div>
    </div>
  </Main>
);

interface UserDetailActionsProps {
  canActivate: boolean;
  canDeactivate: boolean;
  canEditProfile: boolean;
  canManageRoles: boolean;
  canUnlock: boolean;
  handleActivate: () => void;
  handleDeactivate: () => void;
  handleEditProfile: () => void;
  handleManageRoles: () => void;
  handleUnlock: () => void;
  isActivating: boolean;
  isUnlocking: boolean;
}

const UserDetailActions = ({
  canActivate,
  canDeactivate,
  canEditProfile,
  canManageRoles,
  canUnlock,
  handleActivate,
  handleDeactivate,
  handleEditProfile,
  handleManageRoles,
  handleUnlock,
  isActivating,
  isUnlocking,
}: UserDetailActionsProps) => (
  <div className="flex flex-wrap items-center gap-2">
    {canEditProfile && (
      <Button
        className="gap-2 font-medium transition-colors focus-visible:ring-2"
        onClick={handleEditProfile}
        size="sm"
        variant="outline"
      >
        <UserCog className="h-4 w-4" />
        Edit Profile
      </Button>
    )}

    {canManageRoles && (
      <Button
        className="gap-2 font-medium transition-colors focus-visible:ring-2"
        onClick={handleManageRoles}
        size="sm"
        variant="outline"
      >
        <ShieldCheck className="h-4 w-4" />
        Manage Roles
      </Button>
    )}

    {canDeactivate && (
      <Button
        className="focus-visible:ring-destructive/50 gap-2 font-medium transition-colors"
        onClick={handleDeactivate}
        size="sm"
        variant="destructive"
      >
        <UserX className="h-4 w-4" />
        Deactivate
      </Button>
    )}

    {canActivate && (
      <Button
        className="gap-2 font-medium transition-all focus-visible:ring-2"
        disabled={isActivating}
        onClick={handleActivate}
        size="sm"
      >
        {isActivating ? "Activating..." : "Activate"}
      </Button>
    )}

    {canUnlock && (
      <Button
        className="gap-2 font-medium transition-all focus-visible:ring-2"
        disabled={isUnlocking}
        onClick={handleUnlock}
        size="sm"
      >
        <Unlock className="h-4 w-4" />
        {isUnlocking ? "Unlocking..." : "Unlock"}
      </Button>
    )}
  </div>
);

interface UserDetailErrorStateProps {
  error: unknown;
  isError: boolean;
  onRetry: () => void;
}

const UserDetailErrorState = ({
  error,
  isError,
  onRetry,
}: UserDetailErrorStateProps) => {
  const isForbidden = error instanceof ApiError && error.status === 403;
  const isNotFound =
    !isError || (error instanceof ApiError && error.status === 404);

  let title = "Failed to load user";
  let description =
    error instanceof Error
      ? error.message
      : "An unexpected error occurred while loading this user.";

  if (isForbidden) {
    title = "Access denied";
    description = "You do not have permission to view this user.";
  } else if (isNotFound) {
    title = "User not found";
    description = "The user you are looking for does not exist.";
  }

  return (
    <Main className="flex h-[50vh] items-center justify-center">
      <div className="text-center">
        <h2 className="text-xl font-semibold">{title}</h2>
        <p className="text-muted-foreground mt-2">{description}</p>
        <div className="mt-4 flex items-center justify-center gap-2">
          {!(isForbidden || isNotFound) && (
            <Button onClick={onRetry} variant="default">
              Try again
            </Button>
          )}
          <Button asChild variant="outline">
            <Link to="/users">Back to Users</Link>
          </Button>
        </div>
      </div>
    </Main>
  );
};

export const UserDetailPage = () => {
  const { userId } = useParams({ strict: false });
  const {
    data: user,
    error,
    isError,
    isLoading,
    refetch,
  } = useUserQuery(userId ?? "");
  const status = user && isUserStatus(user.status) ? user.status : undefined;

  const {
    canActivate,
    canDeactivate,
    canEditProfile,
    canManageRoles,
    canUnlock,
    handleActivate,
    handleUnlock,
    showDeactivateDialog,
    showEditDialog,
    showRolesDialog,
    setShowDeactivateDialog,
    setShowEditDialog,
    setShowRolesDialog,
    activateMutation,
    unlockMutation,
  } = useUserDetailActions({
    status,
    userId,
  });

  if (isLoading) {
    return <UserDetailSkeleton />;
  }

  if (isError || !user) {
    return (
      <UserDetailErrorState
        error={error}
        isError={isError}
        onRetry={() => {
          refetch();
        }}
      />
    );
  }

  const initials = getInitials(user.name, { maxLength: 2 });

  return (
    <Main className="space-y-6">
      <div className="flex items-center gap-4">
        <Button asChild size="icon" variant="ghost">
          <Link to="/users">
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </Button>
        <div className="flex-1">
          <h1 className="text-2xl font-bold tracking-tight">User Details</h1>
        </div>
        <UserDetailActions
          canActivate={canActivate}
          canDeactivate={canDeactivate}
          canEditProfile={canEditProfile}
          canManageRoles={canManageRoles}
          canUnlock={canUnlock}
          handleActivate={handleActivate}
          handleDeactivate={() => setShowDeactivateDialog(true)}
          handleEditProfile={() => setShowEditDialog(true)}
          handleManageRoles={() => setShowRolesDialog(true)}
          handleUnlock={handleUnlock}
          isActivating={activateMutation.isPending}
          isUnlocking={unlockMutation.isPending}
        />
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        <Card className="md:col-span-1">
          <CardHeader className="text-center">
            <Avatar className="mx-auto h-24 w-24">
              <AvatarImage alt={user.name} src={user.image ?? undefined} />
              <AvatarFallback className="text-2xl">{initials}</AvatarFallback>
            </Avatar>
            <CardTitle className="mt-4">{user.name}</CardTitle>
            <CardDescription>{user.email}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-center gap-2">
              {status ? (
                <UserStatusBadge status={status} />
              ) : (
                <Badge variant="outline">{user.status}</Badge>
              )}
              {user.emailVerified && (
                <Badge variant="outline">Email Verified</Badge>
              )}
            </div>
            <Separator />
            <div className="space-y-2">
              <h4 className="text-sm font-medium">Roles</h4>
              <UserRoleBadges max={10} roles={user.roleSlugs} />
            </div>
          </CardContent>
        </Card>

        <div className="space-y-6 md:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <UserIcon className="h-5 w-5" />
                Account Information
              </CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid gap-4 sm:grid-cols-2">
                <div>
                  <dt className="text-muted-foreground text-sm font-medium">
                    User ID
                  </dt>
                  <dd className="font-mono text-sm">{user.id}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground text-sm font-medium">
                    Email
                  </dt>
                  <dd className="flex items-center gap-2">
                    <Mail className="h-4 w-4" />
                    {user.email}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground text-sm font-medium">
                    Created
                  </dt>
                  <dd className="flex items-center gap-2">
                    <Calendar className="h-4 w-4" />
                    {format(new Date(user.createdAt), "PPP")}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground text-sm font-medium">
                    Last Updated
                  </dt>
                  <dd className="flex items-center gap-2">
                    <Clock className="h-4 w-4" />
                    {format(new Date(user.updatedAt), "PPP")}
                  </dd>
                </div>
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Shield className="h-5 w-5" />
                Security
              </CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid gap-4 sm:grid-cols-2">
                <div>
                  <dt className="text-muted-foreground text-sm font-medium">
                    Failed Login Attempts
                  </dt>
                  <dd
                    className={
                      user.failedLoginAttempts > 0 ? "text-destructive" : ""
                    }
                  >
                    {user.failedLoginAttempts}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground text-sm font-medium">
                    Locked Until
                  </dt>
                  <dd>
                    {user.lockedUntil ? (
                      <span className="text-destructive flex items-center gap-2">
                        <Lock className="h-4 w-4" />
                        {format(new Date(user.lockedUntil), "PPP p")}
                      </span>
                    ) : (
                      <span className="text-muted-foreground">Not locked</span>
                    )}
                  </dd>
                </div>
                {user.deactivatedAt && (
                  <>
                    <div>
                      <dt className="text-muted-foreground text-sm font-medium">
                        Deactivated At
                      </dt>
                      <dd>{format(new Date(user.deactivatedAt), "PPP p")}</dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground text-sm font-medium">
                        Deactivation Reason
                      </dt>
                      <dd>{user.deactivatedReason || "No reason provided"}</dd>
                    </div>
                  </>
                )}
              </dl>
            </CardContent>
          </Card>
        </div>
      </div>

      <EditUserDialog
        onOpenChange={setShowEditDialog}
        open={showEditDialog}
        user={user}
      />

      <RoleAssignmentDialog
        onOpenChange={setShowRolesDialog}
        open={showRolesDialog}
        user={user}
      />

      <DeactivateDialog
        onOpenChange={setShowDeactivateDialog}
        open={showDeactivateDialog}
        user={user}
      />
    </Main>
  );
};
