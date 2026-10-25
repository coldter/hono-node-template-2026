import type * as React from "react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
} from "react";

import { useUIStore } from "@/store";
import type { Theme } from "@/store";

type ResolvedTheme = Exclude<Theme, "system">;

const DEFAULT_THEME = "light";

interface ThemeProviderProps {
  children: React.ReactNode;
  defaultTheme?: Theme;
}

interface ThemeProviderState {
  defaultTheme: Theme;
  resolvedTheme: ResolvedTheme;
  theme: Theme;
  setTheme: (theme: Theme) => void;
  resetTheme: () => void;
}

const initialState: ThemeProviderState = {
  defaultTheme: DEFAULT_THEME,
  resetTheme: () => null,
  resolvedTheme: "light",
  setTheme: () => null,
  theme: DEFAULT_THEME,
};

const ThemeContext = createContext<ThemeProviderState>(initialState);

export const ThemeProvider = ({
  children,
  defaultTheme = DEFAULT_THEME,
  ...props
}: ThemeProviderProps) => {
  const theme = useUIStore((state) => state.theme);
  const setThemeStore = useUIStore((state) => state.setTheme);

  const resolvedTheme = useMemo((): ResolvedTheme => {
    if (theme === "system") {
      return window.matchMedia("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light";
    }

    return theme;
  }, [theme]);

  useEffect(() => {
    const root = window.document.documentElement;
    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");

    const applyTheme = (currentResolvedTheme: ResolvedTheme) => {
      root.classList.remove("light", "dark");
      root.classList.add(currentResolvedTheme);
    };

    const handleChange = () => {
      if (theme === "system") {
        const systemTheme = mediaQuery.matches ? "dark" : "light";
        applyTheme(systemTheme);
      }
    };

    applyTheme(resolvedTheme);

    mediaQuery.addEventListener("change", handleChange);

    return () => mediaQuery.removeEventListener("change", handleChange);
  }, [theme, resolvedTheme]);

  const setTheme = useCallback(
    (nextTheme: Theme) => {
      setThemeStore(nextTheme);
    },
    [setThemeStore]
  );

  const resetTheme = useCallback(() => {
    setThemeStore(DEFAULT_THEME);
  }, [setThemeStore]);

  const contextValue = useMemo(
    () => ({
      defaultTheme,
      resetTheme,
      resolvedTheme,
      setTheme,
      theme,
    }),
    [defaultTheme, resolvedTheme, resetTheme, theme, setTheme]
  );

  return (
    <ThemeContext value={contextValue} {...props}>
      {children}
    </ThemeContext>
  );
};

export const useTheme = () => {
  const context = useContext(ThemeContext);

  if (!context) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }

  return context;
};
