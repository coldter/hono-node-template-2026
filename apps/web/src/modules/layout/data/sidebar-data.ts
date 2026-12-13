import { LayoutDashboard, Palette, Settings, UserCog } from "lucide-react";

import type { SidebarData } from "@/modules/layout/types";

export const sidebarData: SidebarData = {
  navGroups: [
    {
      items: [
        {
          icon: LayoutDashboard,
          title: "Dashboard",
          url: "/dashboard",
        },
      ],
      title: "General",
    },
    {
      items: [
        {
          icon: Settings,
          items: [
            {
              icon: UserCog,
              title: "Profile",
              url: "/settings",
            },
            {
              icon: Palette,
              title: "Appearance",
              url: "/settings/appearance",
            },
          ],
          title: "Settings",
        },
      ],
      title: "Preferences",
    },
  ],
};
