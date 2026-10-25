import { useSyncExternalStore } from "react";

const MOBILE_BREAKPOINT = 768;
const MOBILE_QUERY = `(max-width: ${MOBILE_BREAKPOINT - 1}px)`;

const subscribeToViewportChange = (onChange: () => void) => {
  const mediaQueryList = window.matchMedia(MOBILE_QUERY);

  mediaQueryList.addEventListener("change", onChange);

  return () => mediaQueryList.removeEventListener("change", onChange);
};

export const useIsMobile = () =>
  useSyncExternalStore(
    subscribeToViewportChange,
    () => window.innerWidth < MOBILE_BREAKPOINT
  );
