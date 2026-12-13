import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowRight, Bell, Settings, ShieldCheck } from "lucide-react";

import { getMyAccount } from "@/api.gen/sdk.gen";
import { Main } from "@/modules/layout/main";
import { Badge } from "@/modules/ui/badge";
import { Button } from "@/modules/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/modules/ui/card";
import { Skeleton } from "@/modules/ui/skeleton";
import { sessionQueryOptions } from "@/query/session-query";

export const Dashboard = () => {
  const { data: session } = useQuery(sessionQueryOptions);

  const { data: account, isLoading } = useQuery({
    queryFn: ({ signal }) => getMyAccount({ signal }),
    queryKey: ["account", "me"] as const,
  });

  const user = session?.user;
  const unreadCount = account?.notifications.unreadCount ?? 0;

  return (
    <Main className="space-y-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold tracking-tight">
          Welcome back{user?.name ? `, ${user.name}` : ""}
        </h1>
        <p className="text-muted-foreground text-sm">
          Here is a quick overview of your account.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Account</CardTitle>
            <ShieldCheck className="text-muted-foreground size-4" />
          </CardHeader>
          <CardContent className="space-y-2">
            {isLoading ? (
              <Skeleton className="h-6 w-32" />
            ) : (
              <div className="text-lg font-semibold">
                {account?.profile.name ?? user?.name ?? "User"}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                variant={user?.emailVerified ? "success-light" : "outline"}
              >
                {user?.emailVerified ? "Email verified" : "Email unverified"}
              </Badge>
              <Badge
                variant={user?.twoFactorEnabled ? "success-light" : "outline"}
              >
                {user?.twoFactorEnabled ? "2FA enabled" : "2FA off"}
              </Badge>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Notifications</CardTitle>
            <Bell className="text-muted-foreground size-4" />
          </CardHeader>
          <CardContent className="space-y-2">
            {isLoading ? (
              <Skeleton className="h-7 w-16" />
            ) : (
              <div className="text-2xl font-bold">{unreadCount}</div>
            )}
            <p className="text-muted-foreground text-xs">
              Unread notifications
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Settings</CardTitle>
            <Settings className="text-muted-foreground size-4" />
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-muted-foreground text-xs">
              Update your profile, password, 2FA, and theme.
            </p>
            <Button asChild size="sm" variant="outline">
              <Link to="/settings">
                Open settings
                <ArrowRight className="ms-1 size-3.5" />
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    </Main>
  );
};
