import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { lazy, Suspense, useState } from "react";

import { Avatar, AvatarFallback, AvatarImage } from "@/modules/ui/avatar";
import { Button } from "@/modules/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/modules/ui/dropdown-menu";
import { sessionQueryOptions } from "@/query/session-query";

const LazySignOutDialog = lazy(async () => {
  const { SignOutDialog } = await import("@/modules/common/sign-out-dialog");

  return { default: SignOutDialog };
});

export const ProfileDropdown = () => {
  const [open, setOpen] = useState(false);
  const [hasOpened, setHasOpened] = useState(false);
  const { data: session } = useQuery(sessionQueryOptions);
  const user = session?.user;

  return (
    <>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <Button
            aria-label="Open account menu"
            className="relative h-8 w-8 rounded-full"
            variant="ghost"
          >
            <Avatar className="h-8 w-8">
              <AvatarImage alt={user?.name || ""} src={user?.image || ""} />
              <AvatarFallback>
                {user?.name?.charAt(0).toUpperCase() || "U"}
              </AvatarFallback>
            </Avatar>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuLabel className="font-normal">
            <div className="flex flex-col gap-1.5">
              <p className="text-sm leading-none font-medium">
                {user?.name || "User"}
              </p>
              <p className="text-muted-foreground text-xs leading-none">
                {user?.email || ""}
              </p>
            </div>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            <DropdownMenuItem asChild>
              <Link to="/settings">Profile</Link>
            </DropdownMenuItem>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onClick={() => {
              setHasOpened(true);
              setOpen(true);
            }}
            variant="destructive"
          >
            Sign out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {hasOpened && (
        <Suspense fallback={null}>
          <LazySignOutDialog onOpenChange={setOpen} open={open} />
        </Suspense>
      )}
    </>
  );
};
