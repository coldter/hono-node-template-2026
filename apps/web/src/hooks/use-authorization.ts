import { authorization, buildActor } from "@repo/shared/authorization";
import type { ActorInput } from "@repo/shared/authorization";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";

import { sessionQueryOptions } from "@/query/session-query";

export const authorizerForUser = (user: ActorInput | null | undefined) =>
  authorization.forActor(user ? buildActor(user) : null);

export const useAuthorization = () => {
  const { data: session } = useQuery(sessionQueryOptions);
  const user = session?.user ?? null;

  return useMemo(() => {
    const actor = user ? buildActor(user) : null;

    return {
      actor,
      ...authorization.forActor(actor),
    };
  }, [user]);
};
