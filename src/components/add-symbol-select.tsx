"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useI18n } from "@/i18n/context";
import { buildAddSymbolSelectOptions } from "@/lib/chord-chart/measure-symbol-options";
import { cn } from "@/lib/utils";

export type AddSymbolSelectProps = {
  measureIndex: number;
  nativeSelectId: string;
  onPick: (symbolId: string) => void;
};

export function addSymbolSelectTriggerId(nativeSelectId: string) {
  return `${nativeSelectId}-select-trigger`;
}

export function AddSymbolSelect({
  measureIndex,
  nativeSelectId,
  onPick,
}: AddSymbolSelectProps) {
  const { t } = useI18n();
  const nativeRef = useRef<HTMLSelectElement | null>(null);
  const [value, setValue] = useState<string | undefined>(undefined);
  const [nativeDisabled, setNativeDisabled] = useState(false);

  const symbolItems = useMemo(
    () => buildAddSymbolSelectOptions().filter((o) => o.value !== ""),
    [],
  );

  const syncFromNative = useCallback(() => {
    const sel = nativeRef.current;
    if (!sel) return;
    setValue(sel.value ? sel.value : undefined);
    setNativeDisabled(sel.disabled);
  }, []);

  const setNativeHostRef = useCallback(
    (host: HTMLDivElement | null) => {
      if (!host) return;

      const sel = document.createElement("select");
      sel.id = nativeSelectId;
      sel.name = `addSymbol-${measureIndex}`;
      sel.tabIndex = -1;
      sel.setAttribute("aria-hidden", "true");
      for (const row of buildAddSymbolSelectOptions()) {
        const o = document.createElement("option");
        o.value = row.value;
        o.textContent = row.label;
        sel.appendChild(o);
      }
      sel.value = "";
      host.appendChild(sel);
      nativeRef.current = sel;

      const attrObs = new MutationObserver(() => syncFromNative());
      attrObs.observe(sel, {
        attributes: true,
        attributeFilter: ["disabled"],
      });

      syncFromNative();

      return () => {
        attrObs.disconnect();
        sel.remove();
        nativeRef.current = null;
      };
    },
    [measureIndex, nativeSelectId, syncFromNative],
  );

  const handleValueChange = (symbolId: string) => {
    const sel = nativeRef.current;
    if (sel) {
      sel.value = "";
      sel.dispatchEvent(new Event("change", { bubbles: true }));
    }
    setValue(undefined);
    onPick(symbolId);
  };

  const triggerId = addSymbolSelectTriggerId(nativeSelectId);

  return (
    <div className="relative w-full min-w-0">
      <div
        key={`${nativeSelectId}-${measureIndex}`}
        ref={setNativeHostRef}
        className="sr-only"
        aria-hidden
      />
      <Select
        value={value}
        onValueChange={handleValueChange}
        disabled={nativeDisabled}
      >
        <SelectTrigger
          id={triggerId}
          size="sm"
          className={cn(
            "add-symbol-select-trigger h-[1.75rem] w-full min-w-0 px-2 text-[0.68rem] font-semibold shadow-xs",
          )}
          title={t("addSymbol.title")}
          aria-label={t("addSymbol.measureAria", { n: measureIndex + 1 })}
        >
          <SelectValue placeholder="+" />
        </SelectTrigger>
        <SelectContent position="popper" className="max-h-[min(70vh,24rem)]">
          {symbolItems.map((o) => (
            <SelectItem key={o.value} value={o.value} className="text-xs">
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
