import { create } from "zustand";
import { createJSONStorage, devtools, persist } from "zustand/middleware";

const DOWN_ALERT_TYPES = [
  "offline",
  "auth_expired",
  "session_invalidated",
  "auth_unavailable",
  "maintenance",
  "forbidden",
] as const;

export type DownAlertType = (typeof DOWN_ALERT_TYPES)[number] | null;

interface AlertStoreState {
  clearDownAlert: () => void;
  downAlert: DownAlertType;
  setDownAlert: (alert: DownAlertType) => void;
}

export const useAlertStore = create<AlertStoreState>()(
  devtools(
    persist(
      (set) => ({
        clearDownAlert: () => set({ downAlert: null }),
        downAlert: null,
        setDownAlert: (downAlert) => set({ downAlert }),
      }),
      {
        name: "alert-store",
        partialize: (state) => ({ downAlert: state.downAlert }),
        storage: createJSONStorage(() => sessionStorage),
        version: 1,
      }
    ),
    { enabled: import.meta.env.DEV, name: "AlertStore" }
  )
);
