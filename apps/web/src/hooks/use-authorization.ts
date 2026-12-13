import { buildActor, can as checkPermission } from "@repo/shared/authorization";
import type {
  AppPermission,
  AppTargetedPermission,
  AppUntargetedPermission,
  PermissionTarget,
} from "@repo/shared/authorization";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";

import { sessionQueryOptions } from "@/query/session-query";

interface BoundCan {
  <P extends AppUntargetedPermission>(permission: P): boolean;
  <P extends AppTargetedPermission>(
    permission: P,
    target: PermissionTarget<P>
  ): boolean;
}

export const useAuthorization = () => {
  const { data: session } = useQuery(sessionQueryOptions);
  const user = session?.user ?? null;

  return useMemo(() => {
    const actor = user ? buildActor(user) : null;

    const can = ((permission: AppPermission, target?: unknown) =>
      (
        checkPermission as (
          a: typeof actor,
          p: AppPermission,
          t?: unknown
        ) => boolean
      )(actor, permission, target)) as BoundCan;

    return { actor, can };
  }, [user]);
};
