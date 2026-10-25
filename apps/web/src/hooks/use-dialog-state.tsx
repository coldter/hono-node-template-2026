import { useState } from "react";

export default function useDialogState<T extends string | boolean>(
  initialState: T | null = null
) {
  const [open, setOpen] = useState<T | null>(initialState);

  const toggleOpen = (str: T | null) =>
    setOpen((prev) => (prev === str ? null : str));

  return [open, toggleOpen] as const;
}
