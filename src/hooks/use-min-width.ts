import { useSyncExternalStore } from "react";

/**
 * True when `window.matchMedia` matches (client). SSR / server snapshot is always false.
 */
export function useMinWidth(minPx: number): boolean {
  const query = `(min-width:${minPx}px)`;
  return useSyncExternalStore(
    (onStoreChange) => {
      if (typeof window === "undefined") return () => {};
      const mq = window.matchMedia(query);
      mq.addEventListener("change", onStoreChange);
      return () => mq.removeEventListener("change", onStoreChange);
    },
    () =>
      typeof window !== "undefined" ? window.matchMedia(query).matches : false,
    () => false,
  );
}
