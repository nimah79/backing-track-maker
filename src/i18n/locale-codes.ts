/**
 * BCP 47 language codes that use a right-to-left primary script for UI chrome.
 * When the active locale matches, `document.documentElement.dir` is `rtl`.
 */
export const RTL_LOCALE_CODES = [
  "ar",
  "arc",
  "dv",
  "fa",
  "ha",
  "he",
  "khw",
  "ks",
  "ku",
  "ps",
  "ur",
  "yi",
] as const;

const RTL_SET = new Set<string>(RTL_LOCALE_CODES);

export function isRtlLocale(locale: string): boolean {
  return RTL_SET.has(locale);
}
