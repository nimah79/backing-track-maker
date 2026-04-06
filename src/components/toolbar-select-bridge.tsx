"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
};

export function ToolbarSelectBridge({
  id,
  className,
  triggerClassName,
  title,
  "aria-label": ariaLabel,
}: ToolbarSelectBridgeProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const nativeRef = useRef<HTMLSelectElement | null>(null);
  const [options, setOptions] = useState<OptionRow[]>([]);
  const [value, setValue] = useState(EMPTY_SENTINEL);
  const [nativeDisabled, setNativeDisabled] = useState(false);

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

  useLayoutEffect(() => {
    const host = hostRef.current;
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

    return () => {
      obs.disconnect();
      attrObs.disconnect();
      sel.removeEventListener("change", syncFromNative);
      sel.remove();
      nativeRef.current = null;
    };
  }, [id, syncFromNative]);

  useEffect(() => {
    const t = window.setInterval(() => {
      const sel = nativeRef.current;
      if (!sel) return;
      const nextRadix = nativeValueToRadix(sel.value);
      if (
        nextRadix !== value ||
        sel.disabled !== nativeDisabled ||
        readOptionRows(sel).length !== options.length
      ) {
        syncFromNative();
      }
    }, 400);
    return () => window.clearInterval(t);
  }, [value, nativeDisabled, options.length, syncFromNative]);

  const handleValueChange = (radixVal: string) => {
    const sel = nativeRef.current;
    if (!sel) return;
    const nat = radixValueToNative(radixVal);
    sel.value = nat;
    sel.dispatchEvent(new Event("change", { bubbles: true }));
    setValue(radixVal);
  };

  const triggerId = chartSelectTriggerId(id);

  return (
    <div className={cn("relative w-full min-w-0", className)}>
      <div ref={hostRef} className="sr-only" aria-hidden />
      <Select
        value={value}
        onValueChange={handleValueChange}
        disabled={nativeDisabled}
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
        <SelectContent position="popper">
          {options.map((o) => (
            <SelectItem
              key={`${id}-${nativeValueToRadix(o.value)}`}
              value={nativeValueToRadix(o.value)}
              disabled={o.disabled}
            >
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
