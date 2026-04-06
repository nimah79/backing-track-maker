import type { AppLocale } from "@/lib/locale-preference";

/** BCP 47 tag for `Intl` / `toLocaleString`. */
export function intlLocaleForAppLocale(appLocale: AppLocale): string {
  return appLocale === "fa" ? "fa-IR" : "en-US";
}

/** Localize a numeric value for UI (no grouping; preserves decimals). */
export function formatNumberForUi(
  value: number,
  appLocale: AppLocale,
  options?: Intl.NumberFormatOptions,
): string {
  if (!Number.isFinite(value)) return "";
  const intl = intlLocaleForAppLocale(appLocale);
  return value.toLocaleString(intl, {
    useGrouping: false,
    maximumFractionDigits: 20,
    ...options,
  });
}

/**
 * Replace ASCII digit runs with locale-appropriate digits (e.g. time "12/8",
 * preset names with MIDI numbers).
 */
export function localizeDigitRunsInString(
  s: string,
  appLocale: AppLocale,
): string {
  const intl = intlLocaleForAppLocale(appLocale);
  return s.replace(/\d+(?:\.\d+)?/g, (match) => {
    const n = Number(match);
    return Number.isFinite(n)
      ? n.toLocaleString(intl, {
          useGrouping: false,
          maximumFractionDigits: 20,
        })
      : match;
  });
}

/** Values interpolated into `t()` message templates. */
export function formatMessageParam(
  v: string | number | undefined,
  appLocale: AppLocale,
): string {
  if (v === undefined) return "";
  if (typeof v === "number") {
    if (!Number.isFinite(v)) return "";
    return formatNumberForUi(v, appLocale);
  }
  const trimmed = v.trim();
  if (/^-?\d+$/.test(trimmed)) {
    return formatNumberForUi(Number(trimmed), appLocale);
  }
  if (/^-?\d+\.\d+$/.test(trimmed)) {
    return formatNumberForUi(Number(trimmed), appLocale);
  }
  return String(v);
}
