import { Construction } from "lucide-react";

import { Button } from "@/modules/ui/button";

import { ErrorPage } from "./error-page";

export const MaintenanceError = () => (
  <ErrorPage
    actions={<Button variant="outline">Learn more</Button>}
    codeLabel="Status Code: 503"
    description="The site is not available at the moment. We'll be back online shortly."
    footer="Thank you for your patience. Check back soon for updates."
    icon={<Construction className="h-10 w-10 text-amber-500" />}
    iconWrapperClassName="bg-amber-500/10"
    title="Under Maintenance"
  />
);
