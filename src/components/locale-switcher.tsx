"use client";

import { Languages } from "lucide-react";
import { useCallback, useSyncExternalStore } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useI18n } from "@/i18n/context";
import {
  type AppLocale,
  getLocaleSnapshot,
  setLocalePreference,
  subscribeLocale,
} from "@/lib/locale-preference";

const LOCALES: {
  value: AppLocale;
  labelKey: "header.localeEn" | "header.localeFa";
}[] = [
  { value: "en", labelKey: "header.localeEn" },
  { value: "fa", labelKey: "header.localeFa" },
];

export function LocaleSwitcher() {
  const { t } = useI18n();
  const locale = useSyncExternalStore(
    subscribeLocale,
    getLocaleSnapshot,
    (): AppLocale => "en",
  );

  const onValueChange = useCallback((value: string) => {
    setLocalePreference(value as AppLocale);
  }, []);

  return (
    <Select value={locale} onValueChange={onValueChange}>
      <SelectTrigger
        size="default"
        className="h-9 w-[min(9.5rem,42vw)] gap-2 px-2 sm:w-36"
        aria-label={t("header.switchLocaleAria")}
      >
        <Languages className="size-4 shrink-0 opacity-80" aria-hidden />
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {LOCALES.map((item) => (
          <SelectItem key={item.value} value={item.value}>
            {t(item.labelKey)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
