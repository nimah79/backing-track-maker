"use client";

import { useCallback, useSyncExternalStore } from "react";

/** Tailwind `lg` — only persist side rails on desktop. */
export const DESKTOP_PANEL_MQ = "(min-width: 1024px)";
const STORAGE_KEY = "sf2-desktop-panels-v1";

export type DesktopPanelPrefs = { library: boolean; songOptions: boolean };

const defaultPrefs: DesktopPanelPrefs = { library: true, songOptions: true };

let prefs: DesktopPanelPrefs = { ...defaultPrefs };
const listeners = new Set<() => void>();

function emit() {
  for (const l of listeners) l();
}

function readStorage(): DesktopPanelPrefs | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const d = JSON.parse(raw) as Record<string, unknown>;
    if (typeof d.library !== "boolean" || typeof d.songOptions !== "boolean") {
      return null;
    }
    return { library: d.library, songOptions: d.songOptions };
  } catch {
    return null;
  }
}

function writeStorage(next: DesktopPanelPrefs) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    /* quota / private mode */
  }
}

function isDesktopViewport() {
  return (
    typeof window !== "undefined" && window.matchMedia(DESKTOP_PANEL_MQ).matches
  );
}

function hydrateFromStorageIfDesktop() {
  if (!isDesktopViewport()) return;
  const s = readStorage();
  if (s) prefs = s;
}

/** Ensures the first client read restores desktop prefs before paint (no flash of defaults). */
let didHydrateSnapshot = false;

export function getDesktopPanelServerSnapshot(): DesktopPanelPrefs {
  return defaultPrefs;
}

export function getDesktopPanelSnapshot(): DesktopPanelPrefs {
  if (typeof window !== "undefined" && !didHydrateSnapshot) {
    didHydrateSnapshot = true;
    hydrateFromStorageIfDesktop();
  }
  return prefs;
}

export function subscribeDesktopPanels(onChange: () => void) {
  if (typeof window === "undefined") return () => {};

  listeners.add(onChange);

  const mq = window.matchMedia(DESKTOP_PANEL_MQ);
  const onMqOrStorage = () => {
    hydrateFromStorageIfDesktop();
    onChange();
  };
  mq.addEventListener("change", onMqOrStorage);
  window.addEventListener("storage", onMqOrStorage);

  return () => {
    listeners.delete(onChange);
    mq.removeEventListener("change", onMqOrStorage);
    window.removeEventListener("storage", onMqOrStorage);
  };
}

function patchPrefs(patch: Partial<DesktopPanelPrefs>) {
  prefs = { ...prefs, ...patch };
  if (isDesktopViewport()) writeStorage(prefs);
  emit();
}

export function setDesktopLibraryExpanded(
  next: boolean | ((prev: boolean) => boolean),
) {
  const lib = typeof next === "function" ? next(prefs.library) : next;
  patchPrefs({ library: lib });
}

export function setDesktopSongOptionsExpanded(
  next: boolean | ((prev: boolean) => boolean),
) {
  const so = typeof next === "function" ? next(prefs.songOptions) : next;
  patchPrefs({ songOptions: so });
}

/** Desktop rail expansion + setters (backed by `useSyncExternalStore`). */
export function useDesktopPanelPrefs() {
  const snapshot = useSyncExternalStore(
    subscribeDesktopPanels,
    getDesktopPanelSnapshot,
    getDesktopPanelServerSnapshot,
  );

  const setLibraryExpanded = useCallback(
    (next: boolean | ((prev: boolean) => boolean)) => {
      setDesktopLibraryExpanded(next);
    },
    [],
  );

  const setSongOptionsExpanded = useCallback(
    (next: boolean | ((prev: boolean) => boolean)) => {
      setDesktopSongOptionsExpanded(next);
    },
    [],
  );

  return {
    libraryExpanded: snapshot.library,
    songOptionsExpanded: snapshot.songOptions,
    setLibraryExpanded,
    setSongOptionsExpanded,
  };
}
