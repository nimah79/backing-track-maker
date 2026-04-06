"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useI18n } from "@/i18n/context";
import { cn } from "@/lib/utils";

/** Radix Select.Item rejects `value=""`; native `<option value="">` maps through this. */
const EMPTY_SENTINEL = "__sf2_native_empty__";

export function chartSelectTriggerId(nativeSelectId: string) {
  return `${nativeSelectId}-select-trigger`;
}

function nativeValueToRadix(v: string) {
  return v === "" ? EMPTY_SENTINEL : v;
}

function radixValueToNative(v: string) {
  return v === EMPTY_SENTINEL ? "" : v;
}

type OptionRow = { value: string; label: string; disabled?: boolean };

function readOptionRows(sel: HTMLSelectElement): OptionRow[] {
  const rows: OptionRow[] = [];
  const walk = (container: Element, groupLabel?: string) => {
    for (const child of container.children) {
      if (child instanceof HTMLOptionElement) {
        const base = child.textContent ?? "";
        rows.push({
          value: child.value,
          label: groupLabel ? `${groupLabel} · ${base}` : base,
          disabled: child.disabled,
        });
      } else if (child instanceof HTMLOptGroupElement) {
        walk(child, child.label || undefined);
      }
    }
  };
  walk(sel);
  return rows;
}

type ToolbarSelectBridgeProps = {
  id: string;
  className?: string;
  triggerClassName?: string;
  title?: string;
  "aria-label"?: string;
  /** Filter options by a search field inside the dropdown (native `<select>` stays the source of truth). */
  searchable?: boolean;
};

export function ToolbarSelectBridge({
  id,
  className,
  triggerClassName,
  title,
  "aria-label": ariaLabel,
  searchable = false,
}: ToolbarSelectBridgeProps) {
  const { t } = useI18n();
  const nativeRef = useRef<HTMLSelectElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const valueRef = useRef(EMPTY_SENTINEL);
  const nativeDisabledRef = useRef(false);
  const optionsLenRef = useRef(0);
  const [options, setOptions] = useState<OptionRow[]>([]);
  const [value, setValue] = useState(EMPTY_SENTINEL);
  const [nativeDisabled, setNativeDisabled] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  valueRef.current = value;
  nativeDisabledRef.current = nativeDisabled;
  optionsLenRef.current = options.length;

  const syncFromNative = useCallback(() => {
    const sel = nativeRef.current;
    if (!sel) return;
    let rows = readOptionRows(sel);
    const nv = sel.value;
    const radixV = nativeValueToRadix(nv);
    const has = rows.some((r) => nativeValueToRadix(r.value) === radixV);
    if (!has && nv !== "") {
      rows = [...rows, { value: nv, label: nv, disabled: true }];
    }
    setOptions(rows);
    setValue(radixV);
    setNativeDisabled(sel.disabled);
  }, []);

  const setNativeHostRef = useCallback(
    (host: HTMLDivElement | null) => {
      if (!host) return;

      const sel = document.createElement("select");
      sel.id = id;
      sel.tabIndex = -1;
      sel.setAttribute("aria-hidden", "true");
      host.appendChild(sel);
      nativeRef.current = sel;

      const obs = new MutationObserver(() => {
        syncFromNative();
      });
      obs.observe(sel, {
        childList: true,
        subtree: true,
        characterData: true,
      });

      const attrObs = new MutationObserver(() => syncFromNative());
      attrObs.observe(sel, {
        attributes: true,
        attributeFilter: ["disabled"],
      });

      sel.addEventListener("change", syncFromNative);

      syncFromNative();

      const poll = window.setInterval(() => {
        const s = nativeRef.current;
        if (!s) return;
        const nextRadix = nativeValueToRadix(s.value);
        if (
          nextRadix !== valueRef.current ||
          s.disabled !== nativeDisabledRef.current ||
          readOptionRows(s).length !== optionsLenRef.current
        ) {
          syncFromNative();
        }
      }, 400);

      return () => {
        window.clearInterval(poll);
        obs.disconnect();
        attrObs.disconnect();
        sel.removeEventListener("change", syncFromNative);
        sel.remove();
        nativeRef.current = null;
      };
    },
    [id, syncFromNative],
  );

  const handleValueChange = (radixVal: string) => {
    const sel = nativeRef.current;
    if (!sel) return;
    const nat = radixValueToNative(radixVal);
    sel.value = nat;
    sel.dispatchEvent(new Event("change", { bubbles: true }));
    setValue(radixVal);
  };

  const filteredOptions = useMemo(() => {
    if (!searchable) return options;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        nativeValueToRadix(o.value) === value,
    );
  }, [searchable, options, searchQuery, value]);

  const onSelectOpenChange = useCallback((open: boolean) => {
    if (!open) {
      setSearchQuery("");
      return;
    }
    requestAnimationFrame(() => searchInputRef.current?.focus());
  }, []);

  const triggerId = chartSelectTriggerId(id);

  return (
    <div className={cn("relative w-full min-w-0", className)}>
      <div key={id} ref={setNativeHostRef} className="sr-only" aria-hidden />
      <Select
        value={value}
        onValueChange={handleValueChange}
        disabled={nativeDisabled}
        onOpenChange={searchable ? onSelectOpenChange : undefined}
      >
        <SelectTrigger
          id={triggerId}
          size="default"
          className={cn("w-full min-w-0", triggerClassName)}
          title={title}
          aria-label={ariaLabel}
        >
          <SelectValue placeholder="—" />
        </SelectTrigger>
        <SelectContent
          position="popper"
          viewportClassName={searchable ? "pt-0" : undefined}
        >
          {searchable ? (
            <div
              className="sticky top-0 z-10 border-b border-border bg-popover p-1.5"
              onPointerDown={(e) => e.preventDefault()}
            >
              <Input
                ref={searchInputRef}
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t("chartControls.selectSearchPlaceholder")}
                className="h-8 text-sm"
                onKeyDown={(e) => {
                  if (e.key === "Escape") return;
                  e.stopPropagation();
                }}
                aria-label={t("chartControls.selectSearchPlaceholder")}
              />
            </div>
          ) : null}
          {filteredOptions.length === 0 ? (
            <div className="px-2 py-4 text-center text-sm text-muted-foreground">
              {t("chartControls.selectNoMatches")}
            </div>
          ) : (
            filteredOptions.map((o) => (
              <SelectItem
                key={`${id}-${nativeValueToRadix(o.value)}`}
                value={nativeValueToRadix(o.value)}
                disabled={o.disabled}
              >
                {o.label}
              </SelectItem>
            ))
          )}
        </SelectContent>
      </Select>
    </div>
  );
}
