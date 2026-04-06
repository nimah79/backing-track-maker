"use client";

import { CheckIcon } from "lucide-react";
import { Checkbox as CheckboxPrimitive } from "radix-ui";
import type * as React from "react";
import { forwardRef, useCallback, useRef, useState } from "react";

import { cn } from "@/lib/utils";

/** `id` on the visible Radix control when using `nativeInputId` (pair with `Label htmlFor`). */
export function checkboxNativeTriggerId(nativeInputId: string) {
  return `${nativeInputId}-checkbox`;
}

export type CheckboxProps = React.ComponentPropsWithoutRef<
  typeof CheckboxPrimitive.Root
> & {
  /** Mounts a hidden `<input type="checkbox" id={nativeInputId}>` for `getElementById` / `.checked` (e.g. chart-app). */
  nativeInputId?: string;
};

const Checkbox = forwardRef<
  React.ElementRef<typeof CheckboxPrimitive.Root>,
  CheckboxProps
>(function Checkbox(
  {
    className,
    nativeInputId,
    title,
    id,
    checked: checkedProp,
    defaultChecked,
    onCheckedChange,
    disabled: disabledProp,
    ...rest
  },
  ref,
) {
  const nativeRef = useRef<HTMLInputElement | null>(null);
  const [bridgedChecked, setBridgedChecked] = useState(false);
  const [bridgedDisabled, setBridgedDisabled] = useState(false);

  const syncFromNative = useCallback(() => {
    const el = nativeRef.current;
    if (!el) return;
    setBridgedChecked(el.checked);
    setBridgedDisabled(el.disabled);
  }, []);

  const setNativeHostRef = useCallback(
    (host: HTMLDivElement | null) => {
      if (!host || !nativeInputId) return;

      const inp = document.createElement("input");
      inp.type = "checkbox";
      inp.id = nativeInputId;
      if (title) inp.title = title;
      inp.tabIndex = -1;
      inp.setAttribute("aria-hidden", "true");
      inp.className = "sr-only";
      host.appendChild(inp);
      nativeRef.current = inp;

      const obs = new MutationObserver(() => syncFromNative());
      obs.observe(inp, { attributes: true, attributeFilter: ["disabled"] });

      inp.addEventListener("change", syncFromNative);
      syncFromNative();

      const iv = window.setInterval(syncFromNative, 400);

      return () => {
        window.clearInterval(iv);
        obs.disconnect();
        inp.removeEventListener("change", syncFromNative);
        inp.remove();
        nativeRef.current = null;
      };
    },
    [nativeInputId, title, syncFromNative],
  );

  const handleBridgedChange = useCallback(
    (value: boolean | "indeterminate") => {
      const next = value === true;
      setBridgedChecked(next);
      const el = nativeRef.current;
      if (el) {
        el.checked = next;
        el.dispatchEvent(new Event("change", { bubbles: true }));
      }
    },
    [],
  );

  const rootClassName = cn(
    "peer relative size-4 shrink-0 rounded-[4px] border border-input bg-muted shadow-xs outline-none transition-[color,box-shadow,background-color,border-color] duration-200 ease-out focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 data-[state=checked]:border-primary data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground dark:aria-invalid:ring-destructive/40",
    className,
  );

  const indicatorClassName = cn(
    "pointer-events-none absolute inset-0 flex items-center justify-center text-current",
    "transition-[opacity,transform] duration-200 ease-out",
    "data-[state=checked]:opacity-100 data-[state=checked]:scale-100",
    "data-[state=indeterminate]:opacity-100 data-[state=indeterminate]:scale-100",
    "data-[state=unchecked]:scale-75 data-[state=unchecked]:opacity-0",
  );

  if (nativeInputId) {
    return (
      <>
        <div
          key={nativeInputId}
          ref={setNativeHostRef}
          className="sr-only"
          aria-hidden
        />
        <CheckboxPrimitive.Root
          ref={ref}
          data-slot="checkbox"
          id={checkboxNativeTriggerId(nativeInputId)}
          className={rootClassName}
          title={title}
          onCheckedChange={handleBridgedChange}
          {...rest}
          checked={bridgedChecked}
          disabled={bridgedDisabled}
        >
          <CheckboxPrimitive.Indicator
            data-slot="checkbox-indicator"
            forceMount
            className={indicatorClassName}
          >
            <CheckIcon className="size-3.5" />
          </CheckboxPrimitive.Indicator>
        </CheckboxPrimitive.Root>
      </>
    );
  }

  return (
    <CheckboxPrimitive.Root
      ref={ref}
      data-slot="checkbox"
      id={id}
      className={rootClassName}
      onCheckedChange={onCheckedChange}
      title={title}
      {...rest}
      checked={checkedProp}
      defaultChecked={defaultChecked}
      disabled={disabledProp}
    >
      <CheckboxPrimitive.Indicator
        data-slot="checkbox-indicator"
        forceMount
        className={indicatorClassName}
      >
        <CheckIcon className="size-3.5" />
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  );
});

Checkbox.displayName = "Checkbox";

export { Checkbox };
