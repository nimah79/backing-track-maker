import { isRtlLocale } from "@/i18n/locale-codes";

export const LOCALE_STORAGE_KEY = "sf2-locale";

export const SUPPORTED_APP_LOCALES = ["en", "fa"] as const;
export type AppLocale = (typeof SUPPORTED_APP_LOCALES)[number];

export function normalizeLocale(raw: string | null | undefined): AppLocale {
  return raw === "fa" ? "fa" : "en";
}

export function getLocaleSnapshot(): AppLocale {
  if (typeof window === "undefined") return "en";
  try {
    return normalizeLocale(localStorage.getItem(LOCALE_STORAGE_KEY));
  } catch {
    return "en";
  }
}

export function applyLocaleToDocument(locale: AppLocale) {
  if (typeof document === "undefined") return;
  const html = document.documentElement;
  html.setAttribute("lang", locale);
  html.setAttribute("dir", isRtlLocale(locale) ? "rtl" : "ltr");
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

export function subscribeLocale(onStoreChange: () => void) {
  const handler = () => {
    applyLocaleToDocument(getLocaleSnapshot());
    onStoreChange();
  };
  window.addEventListener("sf2-locale-change", handler);
  window.addEventListener("storage", handler);
  return () => {
    window.removeEventListener("sf2-locale-change", handler);
    window.removeEventListener("storage", handler);
  };
}

export function setLocalePreference(locale: AppLocale) {
  const commit = () => {
    try {
      localStorage.setItem(LOCALE_STORAGE_KEY, locale);
    } catch {
      /* private / blocked storage */
    }
    applyLocaleToDocument(locale);
    window.dispatchEvent(new Event("sf2-locale-change"));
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
