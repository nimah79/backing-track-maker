export const THEME_STORAGE_KEY = "sf2-theme";

export type ThemeMode = "dark" | "light";

export function getThemeSnapshot(): ThemeMode {
  if (typeof window === "undefined") return "dark";
  return window.localStorage.getItem(THEME_STORAGE_KEY) === "light"
    ? "light"
    : "dark";
}

export function subscribeTheme(onStoreChange: () => void) {
  window.addEventListener("sf2-theme-change", onStoreChange);
  window.addEventListener("storage", onStoreChange);
  return () => {
    window.removeEventListener("sf2-theme-change", onStoreChange);
    window.removeEventListener("storage", onStoreChange);
  };
}

export function applyThemeToDocument(theme: ThemeMode) {
  const root = document.documentElement;
  root.classList.toggle("dark", theme === "dark");
  root.classList.toggle("light", theme === "light");
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

export function setThemePreference(theme: ThemeMode) {
  const commit = () => {
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      /* private / blocked storage */
    }
    applyThemeToDocument(theme);
    window.dispatchEvent(new Event("sf2-theme-change"));
  };

  if (
    typeof document !== "undefined" &&
    !prefersReducedMotion() &&
    typeof document.startViewTransition === "function"
  ) {
    document.startViewTransition(commit);
  } else {
    commit();
  }
}
