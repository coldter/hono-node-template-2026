import type { AppPermission, AppTarget } from "@repo/shared/authorization";
import type { ReactNode } from "react";

import { useAuthorization } from "@/hooks/use-authorization";

export type AuthorizedProps<P extends AppPermission> = {
  children: ReactNode;
  fallback?: ReactNode;
  permission: P;
} & ([AppTarget<P>] extends [never]
  ? { target?: never }
  : { target: AppTarget<P> });

export const Authorized = <P extends AppPermission>({
  children,
  fallback = null,
  permission,
  target,
}: AuthorizedProps<P>) => {
  const { can } = useAuthorization();

  // SAFETY: AuthorizedProps guarantees `target` matches AppTarget<P>; widening avoids TS2556 on unresolved conditional tuple spreads.
  const check = can as (perm: AppPermission, item?: AppTarget<P>) => boolean;

  const allowed =
    target === undefined ? check(permission) : check(permission, target);

  if (!allowed) {
    return fallback;
  }

  return children;
};
