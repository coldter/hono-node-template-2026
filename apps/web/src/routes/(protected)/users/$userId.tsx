import { createFileRoute } from "@tanstack/react-router";

import { Authorized } from "@/components/authorized";
import { PermissionDenied } from "@/modules/permissions/permission-denied";
import { UserDetailPage } from "@/modules/users/pages/user-detail-page";

const UserDetailRoute = () => {
  const { userId } = Route.useParams();

  return (
    <Authorized
      fallback={<PermissionDenied requiredPermission="user:view" />}
      permission="user:view"
      target={{ id: userId }}
    >
      <UserDetailPage />
    </Authorized>
  );
};

export const Route = createFileRoute("/(protected)/users/$userId")({
  component: UserDetailRoute,
});
