"use client";

import * as React from "react";
import { Slider } from "@/components/ui/slider";
import { cn } from "@/lib/utils";

function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n));
}

type ChartBridgeSliderProps = {
  id: string;
  min: number;
  max: number;
  defaultValue: number;
  className?: string;
  title?: string;
};

/**
 * Radix Slider synced to a screen-reader-only `<input type="range" id="…">` so
 * chart-app can use `.valueAsNumber` (hidden inputs often report NaN).
 */
export function ChartBridgeSlider({
  id,
  min,
  max,
  defaultValue,
  className,
  title,
}: ChartBridgeSliderProps) {
  const [val, setVal] = React.useState(() => [clamp(defaultValue, min, max)]);

  const hiddenRangeRef = React.useCallback(
    (el: HTMLInputElement | null) => {
      if (!el) return;
      const read = () => {
        const n = Number.parseFloat(el.value);
        if (Number.isFinite(n)) setVal([clamp(n, min, max)]);
      };
      read();
      el.addEventListener("input", read);
      return () => el.removeEventListener("input", read);
    },
    [min, max],
  );

  const syncHidden = React.useCallback(
    (n: number) => {
      const el = document.getElementById(id) as HTMLInputElement | null;
      if (!el) return;
      el.value = String(n);
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
    },
    [id],
  );

  return (
    <div className={cn("w-full min-w-0", className)}>
      <input
        ref={hiddenRangeRef}
        type="range"
        id={id}
        min={min}
        max={max}
        step={1}
        defaultValue={String(clamp(defaultValue, min, max))}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
      />
      <Slider
        min={min}
        max={max}
        step={1}
        value={val}
        onValueChange={(next) => {
          const n = clamp(next[0] ?? min, min, max);
          setVal([n]);
          syncHidden(n);
        }}
        title={title}
      />
    </div>
  );
}
