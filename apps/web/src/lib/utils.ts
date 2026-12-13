export { cn } from "cn";

export const getInitials = (
  name: string,
  options?: { fallback?: string; maxLength?: number }
): string => {
  const initials = name
    .split(" ")
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

  if (!initials) {
    return (options?.fallback ?? "").toUpperCase();
  }

  return options?.maxLength === undefined
    ? initials
    : initials.slice(0, options.maxLength);
};
