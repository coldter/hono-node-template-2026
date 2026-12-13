import { SearchIcon } from "lucide-react";

import { useSearchBar } from "@/context/search-context";
import { cn } from "@/lib/utils";
import { Button } from "@/modules/ui/button";
import { Kbd, KbdGroup } from "@/modules/ui/kbd";

interface SearchProps {
  className?: string;
  placeholder?: string;
}

export const Search = ({
  className = "",
  placeholder = "Search",
}: SearchProps) => {
  const { setOpen } = useSearchBar();

  return (
    <Button
      className={cn(
        "bg-muted/25 group text-muted-foreground hover:bg-accent relative h-8 w-full flex-1 justify-start rounded-md text-sm font-normal shadow-none sm:w-40 sm:pe-12 md:flex-none lg:w-52 xl:w-64",
        className
      )}
      onClick={() => setOpen(true)}
      variant="outline"
    >
      <SearchIcon
        aria-hidden="true"
        className="absolute start-1.5 top-1/2 -translate-y-1/2"
        size={16}
      />
      <span className="ms-4">{placeholder}</span>
      <KbdGroup className="pointer-events-none absolute end-1.5 top-1/2 hidden -translate-y-1/2 sm:inline-flex">
        <Kbd>⌘K</Kbd>
      </KbdGroup>
    </Button>
  );
};
