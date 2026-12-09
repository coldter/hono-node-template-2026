import { Lock } from "lucide-react";

import { ErrorPage } from "./error-page";

export const UnauthorisedError = () => (
  <ErrorPage
    codeLabel="Error Code: 401"
    description="Please log in with the appropriate credentials to access this resource."
    footer="If you believe this is an error, please contact your administrator."
    icon={<Lock className="text-destructive h-10 w-10" />}
    iconWrapperClassName="bg-destructive/10"
    title="Unauthorized Access"
  />
);
