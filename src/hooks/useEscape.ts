import { useEffect } from "react";

export function useEscape(
  active: boolean,
  onEscape: () => void,
  options?: { stopPropagation?: boolean },
): void {
  useEffect(() => {
    if (!active) return;
    if (typeof document === "undefined") return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (options?.stopPropagation) e.stopPropagation();
        e.preventDefault();
        onEscape();
      }
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [active, onEscape, options?.stopPropagation]);
}
