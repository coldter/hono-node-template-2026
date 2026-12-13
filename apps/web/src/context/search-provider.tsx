import type * as React from "react";
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";

import { SearchContext } from "@/context/search-context";

const LazyCommandMenu = lazy(async () => {
  const { CommandMenu } = await import("@/modules/common/command-menu");

  return { default: CommandMenu };
});

interface SearchProviderProps {
  children: React.ReactNode;
}

export const SearchProvider = ({ children }: SearchProviderProps) => {
  const [state, setState] = useState({ hasOpened: false, open: false });

  const setOpen = useCallback<React.Dispatch<React.SetStateAction<boolean>>>(
    (action) => {
      setState((prev) => {
        const nextOpen =
          typeof action === "function" ? action(prev.open) : action;

        return {
          hasOpened: prev.hasOpened || nextOpen,
          open: nextOpen,
        };
      });
    },
    []
  );

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen((prev) => !prev);
      }
    };

    document.addEventListener("keydown", down);

    return () => document.removeEventListener("keydown", down);
  }, [setOpen]);

  const value = useMemo(
    () => ({ open: state.open, setOpen }),
    [setOpen, state.open]
  );

  return (
    <SearchContext value={value}>
      {children}
      {state.hasOpened && (
        <Suspense fallback={null}>
          <LazyCommandMenu />
        </Suspense>
      )}
    </SearchContext>
  );
};
