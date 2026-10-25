import type * as React from "react";
import { createContext, useContext } from "react";

export interface SearchContextType {
  open: boolean;
  setOpen: React.Dispatch<React.SetStateAction<boolean>>;
}

export const SearchContext = createContext<SearchContextType | null>(null);

export const useSearchBar = () => {
  const searchContext = useContext(SearchContext);

  if (!searchContext) {
    throw new Error("useSearchBar has to be used within SearchProvider");
  }

  return searchContext;
};
