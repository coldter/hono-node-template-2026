import { FileQuestion } from "lucide-react";

import { ErrorPage } from "./error-page";

export const NotFoundError = () => (
  <ErrorPage
    codeLabel="Error Code: 404"
    description="It seems like the page you're looking for does not exist or might have been removed."
    footer="You can also search for what you're looking for or use the navigation."
    icon={<FileQuestion className="text-muted-foreground h-10 w-10" />}
    iconWrapperClassName="bg-muted/10"
    title="Page Not Found"
  />
);
