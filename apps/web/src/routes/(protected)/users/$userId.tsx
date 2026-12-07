import { createFileRoute } from "@tanstack/react-router";

import { Authorized } from "@/components/authorized";
import { PermissionDenied } from "@/modules/permissions";
import { UserDetailPage } from "@/modules/users/pages/user-detail-page";

const UserDetailRoute = () => {
  const { userId } = Route.useParams();

  return (
    <Authorized
      action="view"
      fallback={<PermissionDenied requiredPermission="user:view" />}
      resource="user"
      target={{ id: userId }}
    >
      <UserDetailPage />
    </Authorized>
  );
};

export const Route = createFileRoute("/(protected)/users/$userId")({
  component: UserDetailRoute,
});
