import type { AppUntargetedPermission } from "@repo/shared/authorization";
import type { LinkProps } from "@tanstack/react-router";

export interface User {
  name: string;
  email: string;
  avatar: string;
}

export interface BaseNavItem {
  title: string;
  badge?: string;
  icon?: React.ElementType;

  permission?: AppUntargetedPermission | null;
}

type NavUrl = LinkProps["to"] | (string & Record<never, never>);

export type NavLink = BaseNavItem & {
  url: NavUrl;
  items?: never;
};

export type NavCollapsible = BaseNavItem & {
  items: (BaseNavItem & { url: NavUrl })[];
  url?: never;
};

export type NavItem = NavCollapsible | NavLink;

export interface NavGroup {
  title: string;
  items: NavItem[];
}

export interface SidebarData {
  user: User;
  navGroups: NavGroup[];
}
