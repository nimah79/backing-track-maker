import { messagesEn } from "@/i18n/messages/en";
import { getMessageString, interpolate } from "@/i18n/translate";
import { normalizeLocale } from "@/lib/locale-preference";

export type TParams = Record<string, string | number | undefined>;

const root = messagesEn as unknown as Record<string, unknown>;

function documentAppLocale() {
  if (typeof document === "undefined") return "en" as const;
  return normalizeLocale(document.documentElement.getAttribute("lang"));
}

function defaultT(key: string, params?: TParams): string {
  const raw = getMessageString(root, key);
  if (raw === undefined) return key;
  return interpolate(raw, params, documentAppLocale());
}

let translateImpl: (key: string, params?: TParams) => string = defaultT;

/** Swap the active translator (e.g. when a locale bundle loads). */
export function registerTranslator(
  fn: (key: string, params?: TParams) => string,
) {
  translateImpl = fn;
}

/** Imperative translate for non-React modules (chart-app, parsers). Defaults to English. */
export function t(key: string, params?: TParams): string {
  return translateImpl(key, params);
}
