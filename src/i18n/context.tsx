"use client";

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useMemo,
  useSyncExternalStore,
} from "react";
import { messagesEn } from "@/i18n/messages/en";
import { messagesFa } from "@/i18n/messages/fa";
import { registerTranslator, type TParams } from "@/i18n/runtime";
import { getMessageString, interpolate } from "@/i18n/translate";
import {
  type AppLocale,
  getLocaleSnapshot,
  subscribeLocale,
} from "@/lib/locale-preference";

const bundles: Record<AppLocale, Record<string, unknown>> = {
  en: messagesEn as unknown as Record<string, unknown>,
  fa: messagesFa as unknown as Record<string, unknown>,
};

type I18nContextValue = {
  t: (key: string, params?: TParams) => string;
  locale: AppLocale;
};

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const locale = useSyncExternalStore(
    subscribeLocale,
    getLocaleSnapshot,
    (): AppLocale => "en",
  );

  const root = bundles[locale];

  const t = useCallback(
    (key: string, params?: TParams) => {
      const raw = getMessageString(root, key);
      if (raw === undefined) return key;
      return interpolate(raw, params, locale);
    },
    [root, locale],
  );

  useMemo(() => {
    registerTranslator(t);
  }, [t]);

  const value = useMemo(() => ({ t, locale }), [t, locale]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error("useI18n must be used within I18nProvider");
  }
  return ctx;
}
