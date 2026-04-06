import { formatMessageParam } from "@/i18n/format";
import type { AppLocale } from "@/lib/locale-preference";

/** Resolve `a.b.c` in a nested message object. */
export function getMessageString(
  messages: Record<string, unknown>,
  path: string,
): string | undefined {
  const parts = path.split(".");
  let cur: unknown = messages;
  for (const p of parts) {
    if (cur == null || typeof cur !== "object") return undefined;
    cur = (cur as Record<string, unknown>)[p];
  }
  return typeof cur === "string" ? cur : undefined;
}

/** Replace `{{name}}` placeholders (simple ICU-style). Numbers use `toLocaleString`. */
export function interpolate(
  template: string,
  params?: Record<string, string | number | undefined>,
  locale: AppLocale = "en",
): string {
  if (!params) return template;
  return template.replace(/\{\{(\w+)\}\}/g, (_, key: string) => {
    return formatMessageParam(params[key], locale);
  });
}
