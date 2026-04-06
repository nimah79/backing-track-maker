"use client";

import { Moon, Sun } from "lucide-react";
import { useCallback, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/context";
import {
  getThemeSnapshot,
  setThemePreference,
  subscribeTheme,
  type ThemeMode,
} from "@/lib/theme-preference";

export function ThemeToggle() {
  const { t } = useI18n();
  const theme = useSyncExternalStore(
    subscribeTheme,
    getThemeSnapshot,
    (): ThemeMode => "dark",
  );

  const toggle = useCallback(() => {
    setThemePreference(theme === "dark" ? "light" : "dark");
  }, [theme]);

  const isDark = theme === "dark";

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className="shrink-0"
      onClick={toggle}
      aria-label={
        isDark ? t("header.switchToLightAria") : t("header.switchToDarkAria")
      }
      aria-pressed={!isDark}
    >
      {isDark ? (
        <Sun className="size-5" aria-hidden />
      ) : (
        <Moon className="size-5" aria-hidden />
      )}
    </Button>
  );
}
