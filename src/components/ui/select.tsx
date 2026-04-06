"use client";

import { CheckIcon, ChevronDownIcon, ChevronUpIcon } from "lucide-react";
import { Select as SelectPrimitive } from "radix-ui";
import type * as React from "react";
import {
  createContext,
  type RefCallback,
  useCallback,
  useContext,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import { cn } from "@/lib/utils";

/** Matches `duration-200` on SelectContent exit animation. */
const SELECT_CLOSE_DURATION_MS = 200;

function getHtmlDir(): "ltr" | "rtl" {
  if (typeof document === "undefined") return "ltr";
  return document.documentElement.getAttribute("dir") === "rtl" ? "rtl" : "ltr";
}

function subscribeHtmlDir(onStoreChange: () => void) {
  const el = document.documentElement;
  const mo = new MutationObserver(onStoreChange);
  mo.observe(el, { attributes: true, attributeFilter: ["dir"] });
  return () => mo.disconnect();
}

type SelectCloseAnimContextValue = { exiting: boolean };

const SelectCloseAnimContext = createContext<SelectCloseAnimContextValue>({
  exiting: false,
});

function useSelectCloseAnim() {
  return useContext(SelectCloseAnimContext);
}

function Select({
  open: openProp,
  defaultOpen,
  onOpenChange,
  dir: dirProp,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Root>) {
  const htmlDir = useSyncExternalStore(
    subscribeHtmlDir,
    getHtmlDir,
    (): "ltr" | "rtl" => "ltr",
  );
  const dir = dirProp ?? htmlDir;

  const isControlled = openProp !== undefined;
  const [internalOpen, setInternalOpen] = useState(defaultOpen ?? false);
  const [exiting, setExiting] = useState(false);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Synchronous guard — `exiting` state is stale if Radix fires `true` in the same tick as close. */
  const exitingRef = useRef(false);

  const clearCloseTimer = useCallback(() => {
    if (closeTimerRef.current !== null) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const radixOpen = isControlled ? openProp : internalOpen;

  const handleOpenChange = useCallback(
    (next: boolean) => {
      if (next) {
        // While the exit animation runs, Radix can emit a stray `true` (focus/pointer
        // churn). Applying it would clear the close timer and leave the menu open.
        if (exitingRef.current) return;
        clearCloseTimer();
        exitingRef.current = false;
        setExiting(false);
        if (!isControlled) setInternalOpen(true);
        onOpenChange?.(true);
        return;
      }
      if (isControlled) {
        onOpenChange?.(false);
        return;
      }
      clearCloseTimer();
      exitingRef.current = true;
      setExiting(true);
      closeTimerRef.current = setTimeout(() => {
        exitingRef.current = false;
        setExiting(false);
        setInternalOpen(false);
        onOpenChange?.(false);
        closeTimerRef.current = null;
      }, SELECT_CLOSE_DURATION_MS);
    },
    [isControlled, onOpenChange, clearCloseTimer],
  );

  return (
    <SelectCloseAnimContext.Provider value={{ exiting }}>
      <SelectPrimitive.Root
        data-slot="select"
        {...props}
        dir={dir}
        open={radixOpen}
        onOpenChange={handleOpenChange}
      />
    </SelectCloseAnimContext.Provider>
  );
}

function SelectGroup({
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Group>) {
  return <SelectPrimitive.Group data-slot="select-group" {...props} />;
}

function SelectValue({
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Value>) {
  return <SelectPrimitive.Value data-slot="select-value" {...props} />;
}

function MarqueeOverflowRegion({
  variant,
  children,
}: {
  variant: "trigger" | "item";
  children: React.ReactNode;
}) {
  const detachRef = useRef<(() => void) | null>(null);

  const innerSlot =
    variant === "trigger"
      ? "select-value-marquee-inner"
      : "select-item-marquee-inner";
  const outerRegionClass =
    variant === "trigger"
      ? "select-trigger-value-region"
      : "select-item-value-region";

  const setRegionRef: RefCallback<HTMLDivElement> = (outer) => {
    detachRef.current?.();
    detachRef.current = null;
    if (!outer) return;

    const inner = outer.querySelector<HTMLElement>(`[data-slot=${innerSlot}]`);
    if (!inner) return;

    const apply = () => {
      const delta = Math.max(
        0,
        Math.ceil(inner.scrollWidth - outer.clientWidth),
      );
      if (delta > 1) {
        outer.dataset.overflows = "true";
        outer.style.setProperty("--select-marquee-delta", `${delta}px`);
      } else {
        delete outer.dataset.overflows;
        outer.style.removeProperty("--select-marquee-delta");
      }
    };

    const ro = new ResizeObserver(apply);
    ro.observe(outer);
    ro.observe(inner);

    const mo = new MutationObserver(apply);
    mo.observe(inner, {
      childList: true,
      subtree: true,
      characterData: true,
    });

    apply();

    detachRef.current = () => {
      ro.disconnect();
      mo.disconnect();
    };
  };

  return (
    <div
      data-slot={
        variant === "trigger"
          ? "select-trigger-value-region"
          : "select-item-value-region"
      }
      className={cn(
        "relative min-w-0 overflow-hidden text-start",
        variant === "trigger" && "flex-1",
        variant === "item" && "w-max max-w-full",
        outerRegionClass,
      )}
      ref={setRegionRef}
    >
      <div
        data-slot={innerSlot}
        className={cn(
          "flex min-w-0 items-center gap-2 whitespace-nowrap",
          variant === "trigger" &&
            "[&_[data-slot=select-value]]:flex [&_[data-slot=select-value]]:min-w-0 [&_[data-slot=select-value]]:items-center [&_[data-slot=select-value]]:gap-2",
          variant === "item" &&
            "[&>span]:inline-block [&>span]:max-w-none [&>span]:shrink-0 [&>span]:whitespace-nowrap",
        )}
      >
        {children}
      </div>
    </div>
  );
}

function SelectTrigger({
  className,
  size = "default",
  children,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Trigger> & {
  size?: "sm" | "default";
}) {
  const { exiting } = useSelectCloseAnim();
  return (
    <SelectPrimitive.Trigger
      data-slot="select-trigger"
      data-size={size}
      className={cn(
        "group flex w-fit min-w-0 items-center justify-between gap-2 rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-xs transition-[color,box-shadow,background-color] duration-200 ease-out outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 data-[placeholder]:text-muted-foreground data-[size=default]:h-9 data-[size=sm]:h-8 dark:bg-input/30 dark:hover:bg-input/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 [&_svg:not([class*='text-'])]:text-muted-foreground",
        className,
      )}
      {...props}
    >
      <MarqueeOverflowRegion variant="trigger">
        {children}
      </MarqueeOverflowRegion>
      <SelectPrimitive.Icon asChild>
        <ChevronDownIcon
          className={cn(
            "size-4 opacity-50 transition-transform duration-200 ease-out",
            exiting ? "rotate-0" : "group-data-[state=open]:rotate-180",
          )}
        />
      </SelectPrimitive.Icon>
    </SelectPrimitive.Trigger>
  );
}

function SelectContent({
  className,
  children,
  position = "popper",
  align = "center",
  viewportClassName,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Content> & {
  viewportClassName?: string;
}) {
  const { exiting } = useSelectCloseAnim();
  return (
    <SelectPrimitive.Portal>
      <SelectPrimitive.Content
        data-slot="select-content"
        className={cn(
          "relative z-50 max-h-(--radix-select-content-available-height) min-w-[8rem] origin-(--radix-select-content-transform-origin) overflow-hidden rounded-md border bg-popover text-popover-foreground shadow-md outline-none",
          position === "popper" &&
            "min-w-[max(8rem,var(--radix-select-trigger-width))] w-max max-w-[min(37.5rem,calc(100vw-1.5rem),var(--radix-select-content-available-width))]",
          "duration-200 ease-out",
          exiting
            ? [
                "animate-out fade-out-0 zoom-out-95",
                "data-[side=bottom]:slide-out-to-top-2",
                "data-[side=left]:slide-out-to-right-2",
                "data-[side=right]:slide-out-to-left-2",
                "data-[side=top]:slide-out-to-bottom-2",
              ]
            : [
                "data-[state=open]:animate-in data-[state=closed]:animate-out",
                "data-[state=open]:fade-in-0 data-[state=closed]:fade-out-0",
                "data-[state=open]:zoom-in-95 data-[state=closed]:zoom-out-95",
                "data-[side=bottom]:data-[state=open]:slide-in-from-top-2 data-[side=bottom]:data-[state=closed]:slide-out-to-top-2",
                "data-[side=left]:data-[state=open]:slide-in-from-right-2 data-[side=left]:data-[state=closed]:slide-out-to-right-2",
                "data-[side=right]:data-[state=open]:slide-in-from-left-2 data-[side=right]:data-[state=closed]:slide-out-to-left-2",
                "data-[side=top]:data-[state=open]:slide-in-from-bottom-2 data-[side=top]:data-[state=closed]:slide-out-to-bottom-2",
              ],

          position === "popper" &&
            "data-[side=bottom]:translate-y-1 data-[side=left]:-translate-x-1 data-[side=right]:translate-x-1 data-[side=top]:-translate-y-1",
          className,
        )}
        position={position}
        align={align}
        {...props}
      >
        <SelectScrollUpButton />
        <SelectPrimitive.Viewport
          data-slot="select-viewport"
          className={cn(
            "p-1",
            viewportClassName,
            position === "popper" &&
              "h-[var(--radix-select-content-available-height)] w-max min-w-[max(8rem,var(--radix-select-trigger-width))] max-w-full scroll-my-1",
          )}
        >
          {children}
        </SelectPrimitive.Viewport>
        <SelectScrollDownButton />
      </SelectPrimitive.Content>
    </SelectPrimitive.Portal>
  );
}

function SelectLabel({
  className,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Label>) {
  return (
    <SelectPrimitive.Label
      data-slot="select-label"
      className={cn("px-2 py-1.5 text-xs text-muted-foreground", className)}
      {...props}
    />
  );
}

function SelectItem({
  className,
  children,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Item>) {
  return (
    <SelectPrimitive.Item
      data-slot="select-item"
      className={cn(
        "relative flex w-max min-w-[max(8rem,var(--radix-select-trigger-width))] max-w-full cursor-pointer items-center gap-2 rounded-sm py-1.5 ps-2 pe-2 text-sm outline-hidden select-none transition-colors duration-150 ease-out focus:bg-accent focus:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50 data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground data-[state=checked]:pe-8 max-md:w-full max-md:min-w-0 max-md:items-start [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 [&_svg:not([class*='text-'])]:text-muted-foreground *:[span]:last:flex *:[span]:last:items-center *:[span]:last:gap-2",
        className,
      )}
      {...props}
    >
      <MarqueeOverflowRegion variant="item">
        <SelectPrimitive.ItemText className="min-w-0 text-start">
          {children}
        </SelectPrimitive.ItemText>
      </MarqueeOverflowRegion>
      <SelectPrimitive.ItemIndicator
        data-slot="select-item-indicator"
        className="absolute end-2 top-1/2 flex size-3.5 -translate-y-1/2 items-center justify-center text-accent-foreground max-md:top-2 max-md:translate-y-0"
      >
        <CheckIcon className="size-4" />
      </SelectPrimitive.ItemIndicator>
    </SelectPrimitive.Item>
  );
}

function SelectSeparator({
  className,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Separator>) {
  return (
    <SelectPrimitive.Separator
      data-slot="select-separator"
      className={cn("pointer-events-none -mx-1 my-1 h-px bg-border", className)}
      {...props}
    />
  );
}

function SelectScrollUpButton({
  className,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.ScrollUpButton>) {
  return (
    <SelectPrimitive.ScrollUpButton
      data-slot="select-scroll-up-button"
      className={cn(
        "flex cursor-default items-center justify-center py-1",
        className,
      )}
      {...props}
    >
      <ChevronUpIcon className="size-4" />
    </SelectPrimitive.ScrollUpButton>
  );
}

function SelectScrollDownButton({
  className,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.ScrollDownButton>) {
  return (
    <SelectPrimitive.ScrollDownButton
      data-slot="select-scroll-down-button"
      className={cn(
        "flex cursor-default items-center justify-center py-1",
        className,
      )}
      {...props}
    >
      <ChevronDownIcon className="size-4" />
    </SelectPrimitive.ScrollDownButton>
  );
}

export {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectScrollDownButton,
  SelectScrollUpButton,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
};
