import { ShieldBan } from "lucide-react";

import { ErrorPage } from "./error-page";

export const ForbiddenError = () => (
  <ErrorPage
    codeLabel="Error Code: 403"
    description="You don't have the necessary permission to view this resource."
    footer="If you believe this is an error, please contact your administrator."
    icon={<ShieldBan className="text-destructive h-10 w-10" />}
    iconWrapperClassName="bg-destructive/10"
    title="Access Forbidden"
  />
);
