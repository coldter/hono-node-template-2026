import { BoxSelectIcon } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/modules/ui/empty";

interface FullPageEmptyStateProps {
  children?: React.ReactNode;
  className?: string;
  description?: string;
  icon?: LucideIcon;
  iconSlot?: ReactNode;
  title: string;
}

export const FullPageEmptyState = ({
  icon: Icon = BoxSelectIcon,
  iconSlot,
  title,
  description,
  children,
  className,
}: FullPageEmptyStateProps) => (
  <div
    className={cn(
      "flex min-h-[calc(100vh-4rem)] items-center justify-center p-4 text-center",
      className
    )}
  >
    <Empty className="max-w-xl flex-none">
      <EmptyHeader>
        <EmptyMedia className="size-16 rounded-full" variant="icon">
          {iconSlot ?? <Icon className="size-8" strokeWidth={1.5} />}
        </EmptyMedia>
        <EmptyTitle className="text-xl font-semibold">{title}</EmptyTitle>
        {description && <EmptyDescription>{description}</EmptyDescription>}
      </EmptyHeader>
      {children && <EmptyContent>{children}</EmptyContent>}
    </Empty>
  </div>
);
