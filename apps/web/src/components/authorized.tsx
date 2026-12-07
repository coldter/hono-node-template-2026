import type {
  AppAction,
  AppResource,
  AppTarget,
} from "@repo/shared/authorization";
import type { ReactNode } from "react";

import { useAuthorization } from "@/hooks/use-authorization";

export type AuthorizedProps<R extends AppResource, A extends AppAction<R>> = {
  action: A;
  children: ReactNode;
  fallback?: ReactNode;
  resource: R;
} & ([AppTarget<R, A>] extends [never]
  ? { target?: never }
  : { target: AppTarget<R, A> });

export const Authorized = <R extends AppResource, A extends AppAction<R>>({
  action,
  children,
  fallback = null,
  resource,
  target,
}: AuthorizedProps<R, A>) => {
  const { can } = useAuthorization();

  // SAFETY: AuthorizedProps guarantees `target` matches AppTarget<R, A>; widening avoids TS2556 on unresolved conditional tuple spreads.
  const check = can as (
    res: AppResource,
    act: AppAction<R>,
    item?: AppTarget<R, A>
  ) => boolean;

  const allowed =
    target === undefined
      ? check(resource, action)
      : check(resource, action, target);

  if (!allowed) {
    return fallback;
  }

  return children;
};
