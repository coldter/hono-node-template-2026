import { createFileRoute, redirect } from "@tanstack/react-router";

import { clearSession } from "@/modules/auth/helpers";
import { AuthenticatedLayout } from "@/modules/layout/authenticated-layout";
import { sessionQueryOptions } from "@/query/session-query";
import { useAlertStore } from "@/store/alert";
import { useLastUserStore } from "@/store/last-user";

const ProtectedLayout = () => <AuthenticatedLayout />;

export const Route = createFileRoute("/(protected)")({
  beforeLoad: async ({ context, location }) => {
    const hadCachedSession = Boolean(
      context.queryClient.getQueryData(sessionQueryOptions.queryKey)
    );

    const session =
      await context.queryClient.ensureQueryData(sessionQueryOptions);

    if (!session) {
      if (hadCachedSession) {
        useAlertStore.getState().setDownAlert("session_invalidated");
        clearSession();
      }

      throw redirect({
        search: {
          redirect: location.href,
        },
        to: "/login",
      });
    }

    useLastUserStore.getState().setLastUser(session.user);

    return {
      session,
    };
  },
  component: ProtectedLayout,
});
