import { ServerCrash } from "lucide-react";

import { ErrorPage } from "./error-page";

type GeneralErrorProps = React.HTMLAttributes<HTMLDivElement> & {
  minimal?: boolean;
};

export const GeneralError = ({
  className,
  minimal = false,
}: GeneralErrorProps) => (
  <ErrorPage
    className={className}
    codeLabel="Error Code: 500"
    description="We apologize for the inconvenience. Please try again later."
    footer="If this problem persists, please contact support."
    icon={<ServerCrash className="text-destructive h-10 w-10" />}
    iconWrapperClassName="bg-destructive/10"
    minimal={minimal}
    title="Something Went Wrong"
  />
);
