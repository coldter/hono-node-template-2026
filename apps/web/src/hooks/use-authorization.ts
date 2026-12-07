import { authorization, buildActor } from "@repo/shared/authorization";
import type { ActorInput } from "@repo/shared/authorization";
import { useMemo } from "react";

import { useUserStore } from "@/store/user";

export const authorizerForUser = (user: ActorInput | null | undefined) =>
  authorization.forActor(user ? buildActor(user) : null);

export const useAuthorization = () => {
  const user = useUserStore((state) => state.user);

  return useMemo(() => {
    const actor = user ? buildActor(user) : null;

    return {
      actor,
      ...authorization.forActor(actor),
    };
  }, [user]);
};
