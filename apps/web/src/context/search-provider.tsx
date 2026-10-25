import type * as React from "react";
import { useEffect, useMemo, useState } from "react";

import { SearchContext } from "@/context/search-context";
import { CommandMenu } from "@/modules/common/command-menu";

interface SearchProviderProps {
  children: React.ReactNode;
}

export const SearchProvider = ({ children }: SearchProviderProps) => {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen((prev) => !prev);
      }
    };

    document.addEventListener("keydown", down);

    return () => document.removeEventListener("keydown", down);
  }, []);

  const value = useMemo(() => ({ open, setOpen }), [open]);

  return (
    <SearchContext value={value}>
      {children}
      <CommandMenu />
    </SearchContext>
  );
};
