import { Spinner } from "@/modules/ui/spinner";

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
    iconSlot={<Spinner className="text-muted-foreground size-10" />}
    title={title}
  />
);
