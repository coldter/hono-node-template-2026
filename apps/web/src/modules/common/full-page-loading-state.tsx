import { Loader2 } from "lucide-react";

import { FullPageEmptyState } from "./full-page-empty-state";

interface FullPageLoadingStateProps {
  description?: string;
  title?: string;
}

export const FullPageLoadingState = ({
  title = "Fetching...",
  description = "Please wait while we fetch your data...",
}: FullPageLoadingStateProps) => (
  <FullPageEmptyState
    description={description}
    iconSlot={
      <Loader2 className="text-muted-foreground size-10 animate-spin" />
    }
    title={title}
  />
);
