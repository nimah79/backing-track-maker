"use client";

import {
  ChevronLeft,
  ChevronRight,
  Github,
  Library,
  SlidersHorizontal,
} from "lucide-react";
import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  ArrangementMixFields,
  PlaybackTransport,
  SongLibrarySection,
} from "@/components/chart-control-sections";
import { LocaleSwitcher } from "@/components/locale-switcher";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Checkbox, checkboxNativeTriggerId } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useI18n } from "@/i18n/context";
import { t as tChart } from "@/i18n/runtime";
import {
  attachChordChartApp,
  clearSongTitleDialogPending,
  commitSongTitleDialogFromDom,
  refreshChordChartDom,
  registerMeasuresGridEl,
  registerMeasuresSectionEl,
  repopulateMeasuresGridIfCleared,
  resetChordChartAppListeners,
  type SongTitleDialogMode,
  setChordChartUiBridge,
  syncExportDialogCheckboxes,
  syncPausedPlaybackHighlightToDom,
} from "@/lib/chord-chart/chart-app";
import { useDesktopPanelPrefs } from "@/lib/desktop-panel-store";
import { cn } from "@/lib/utils";

/** Matched on library + song-options asides so panel titles align across the layout. */
const sidePanelHeaderRow =
  "flex w-full min-h-0 shrink-0 flex-wrap items-center gap-2 border-b border-border px-2 py-2";
const sidePanelHeaderTitle =
  "min-w-0 min-h-0 flex-1 truncate ps-1 text-sm font-medium leading-snug";

/** Must match `max-lg:duration-300` on mobile sheets + small buffer before unmounting panel identity. */
const MOBILE_PANEL_CLOSE_MS = 320;

function scheduleSyncExportDialogCheckboxes() {
  queueMicrotask(() => {
    if (syncExportDialogCheckboxes()) return;
    requestAnimationFrame(() => {
      syncExportDialogCheckboxes();
    });
  });
}

/**
 * Must never re-render when the parent updates. Any reconcile of `#measuresGrid` clears
 * imperative measure DOM (pause highlight, chords). That used to happen on RTL/fa: `t()` →
 * `measuresAria` string updates after hydration or `dir`/locale sync, which changed props and
 * defeated `memo` by label comparison.
 *
 * `aria-label` is updated from the parent via `useLayoutEffect` (locale / `t`), not React props.
 */
const MeasuresImperativeRegion = memo(
  function MeasuresImperativeRegion() {
    return (
      <section
        id="measures"
        className="min-w-0 w-full"
        ref={(node) => registerMeasuresSectionEl(node)}
      >
        <div
          id="measuresGrid"
          className="staff-sheet min-w-0 w-full"
          ref={(node) => registerMeasuresGridEl(node)}
        />
      </section>
    );
  },
  () => true,
);

export function ChordChartClient() {
  const { t } = useI18n();
  const [importOpen, setImportOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportMp3Open, setExportMp3Open] = useState(false);
  const [creditsOpen, setCreditsOpen] = useState(false);
  const [toolbarBtnDisabled, setToolbarBtnDisabled] = useState({
    playChart: true,
    stopChart: true,
    exportMp3: true,
    deleteSong: true,
  });
  const [playChartButtonText, setPlayChartButtonText] = useState(() =>
    t("transport.play"),
  );
  const {
    libraryExpanded,
    songOptionsExpanded,
    setLibraryExpanded,
    setSongOptionsExpanded,
  } = useDesktopPanelPrefs();
  const [appInitOverlay, setAppInitOverlay] = useState<{
    visible: boolean;
    message: string;
    isError: boolean;
  }>({ visible: true, message: t("overlay.initLoading"), isError: false });
  const [songTitleDialog, setSongTitleDialog] = useState<{
    open: boolean;
    mode: SongTitleDialogMode;
    title: string;
    composer: string;
  }>({
    open: false,
    mode: "new",
    title: t("songTitle.defaultTitle"),
    composer: t("songTitle.defaultComposer"),
  });
  const [mobilePanel, setMobilePanel] = useState<null | "mix" | "songs">(null);
  /** Drives enter/exit CSS; `mobilePanel` stays set until exit animation finishes so the sheet stays mounted. */
  const [mobilePanelVisible, setMobilePanelVisible] = useState(false);
  const mobileCloseTimerRef = useRef<number | null>(null);
  const mobilePanelRef = useRef(mobilePanel);
  const mobilePanelVisibleRef = useRef(mobilePanelVisible);
  mobilePanelRef.current = mobilePanel;
  mobilePanelVisibleRef.current = mobilePanelVisible;

  const bridgeAttached = useRef(false);

  /** Keep `#measures` aria-label in sync without re-rendering `MeasuresImperativeRegion`. */
  useLayoutEffect(() => {
    const section = document.getElementById("measures");
    if (section) {
      section.setAttribute("aria-label", t("chart.measuresAria"));
    }
  }, [t]);

  /**
   * Re-apply paused highlight after React’s DOM commit, **before** paint. Toolbar updates can
   * touch the tree in the same frame as pause; this keeps `.playing` visible. (We only sync
   * here — no `renderMeasures` / nested-root unmount.)
   */
  useLayoutEffect(() => {
    syncPausedPlaybackHighlightToDom();
  });

  /**
   * After paint: repair the grid if React cleared it, then sync again. `renderMeasures` must stay
   * out of `useLayoutEffect` (nested `createRoot` unmount during commit).
   */
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      if (
        typeof window !== "undefined" &&
        (window as Window & { SF2_PAUSE_DEBUG?: boolean }).SF2_PAUSE_DEBUG ===
          true
      ) {
        console.log(
          "[sf2:pause] ChordChartClient shell rAF → repopulate + sync",
        );
      }
      repopulateMeasuresGridIfCleared();
      syncPausedPlaybackHighlightToDom();
    });
    return () => cancelAnimationFrame(id);
  });

  const clearMobileCloseTimer = useCallback(() => {
    if (mobileCloseTimerRef.current != null) {
      window.clearTimeout(mobileCloseTimerRef.current);
      mobileCloseTimerRef.current = null;
    }
  }, []);

  const openMobilePanel = useCallback(
    (which: "mix" | "songs") => {
      clearMobileCloseTimer();
      setMobilePanel(which);
      requestAnimationFrame(() => {
        setMobilePanelVisible(true);
      });
    },
    [clearMobileCloseTimer],
  );

  const startCloseMobilePanel = useCallback(() => {
    if (!mobilePanelVisible) return;
    clearMobileCloseTimer();
    setMobilePanelVisible(false);
    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reducedMotion) {
      setMobilePanel(null);
      return;
    }
    mobileCloseTimerRef.current = window.setTimeout(() => {
      mobileCloseTimerRef.current = null;
      setMobilePanel(null);
    }, MOBILE_PANEL_CLOSE_MS);
  }, [clearMobileCloseTimer, mobilePanelVisible]);

  const commitMobilePanelClosed = useCallback(() => {
    clearMobileCloseTimer();
    setMobilePanel(null);
  }, [clearMobileCloseTimer]);

  const onLibrarySheetTransitionEnd = useCallback(
    (e: React.TransitionEvent<HTMLElement>) => {
      if (e.target !== e.currentTarget) return;
      if (
        e.propertyName !== "transform" &&
        e.propertyName !== "opacity" &&
        e.propertyName !== "translate"
      )
        return;
      if (mobilePanelRef.current !== "songs" || mobilePanelVisibleRef.current)
        return;
      commitMobilePanelClosed();
    },
    [commitMobilePanelClosed],
  );

  const onMixSheetTransitionEnd = useCallback(
    (e: React.TransitionEvent<HTMLElement>) => {
      if (e.target !== e.currentTarget) return;
      if (
        e.propertyName !== "transform" &&
        e.propertyName !== "opacity" &&
        e.propertyName !== "translate"
      )
        return;
      if (mobilePanelRef.current !== "mix" || mobilePanelVisibleRef.current)
        return;
      commitMobilePanelClosed();
    },
    [commitMobilePanelClosed],
  );

  const setChartRootEl = useCallback(
    (el: HTMLDivElement | null) => {
      if (el) {
        if (bridgeAttached.current) return;
        bridgeAttached.current = true;
        setChordChartUiBridge({
          openImportDialog: () => setImportOpen(true),
          closeImportDialog: () => setImportOpen(false),
          openExportDialog: () => {
            setExportOpen(true);
            scheduleSyncExportDialogCheckboxes();
          },
          closeExportDialog: () => setExportOpen(false),
          openExportMp3Dialog: () => setExportMp3Open(true),
          closeExportMp3Dialog: () => setExportMp3Open(false),
          patchToolbarDisabled: (patch) => {
            const { playChartButtonText: playLabel, ...rest } = patch;
            if (Object.keys(rest).length > 0) {
              setToolbarBtnDisabled((prev) => ({ ...prev, ...rest }));
            }
            if (playLabel !== undefined) {
              setPlayChartButtonText(playLabel);
            }
          },
          setAppInitOverlay: (patch) => {
            setAppInitOverlay((prev) => {
              if (!patch.visible) {
                return { visible: false, message: "", isError: false };
              }
              return {
                visible: true,
                message: patch.message ?? prev.message,
                isError: patch.isError === true,
              };
            });
          },
          openSongTitleDialog: (mode: SongTitleDialogMode) => {
            setSongTitleDialog({
              open: true,
              mode,
              title: tChart("songTitle.defaultTitle"),
              composer: tChart("songTitle.defaultComposer"),
            });
          },
          closeSongTitleDialog: () => {
            setSongTitleDialog((prev) => ({ ...prev, open: false }));
          },
        });
        attachChordChartApp();
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            refreshChordChartDom();
          });
        });
      } else {
        if (!bridgeAttached.current) return;
        bridgeAttached.current = false;
        clearMobileCloseTimer();
        setMobilePanelVisible(false);
        setMobilePanel(null);
        resetChordChartAppListeners();
        setChordChartUiBridge(null);
      }
    },
    [clearMobileCloseTimer],
  );

  const onExportOpenChange = useCallback((open: boolean) => {
    setExportOpen(open);
    if (open) scheduleSyncExportDialogCheckboxes();
  }, []);

  const onSongTitleDialogOpenChange = useCallback((open: boolean) => {
    setSongTitleDialog((prev) => ({ ...prev, open }));
    if (!open) clearSongTitleDialogPending();
  }, []);

  const songToolbar = {
    deleteSong: toolbarBtnDisabled.deleteSong,
    exportMp3: toolbarBtnDisabled.exportMp3,
  };

  const playbackToolbar = {
    playChart: toolbarBtnDisabled.playChart,
    stopChart: toolbarBtnDisabled.stopChart,
  };

  return (
    <div
      ref={setChartRootEl}
      className="chart-page flex h-dvh max-h-dvh min-h-0 flex-col overflow-hidden"
      aria-busy={appInitOverlay.visible && !appInitOverlay.isError}
    >
      <header className="shrink-0">
        <Card className="rounded-none border-x-0 border-t-0 shadow-none">
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5 sm:py-4">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2 sm:gap-3">
              <button
                type="button"
                className={cn(
                  "min-w-0 text-lg font-semibold leading-none tracking-tight text-foreground",
                  "rounded-md text-start transition-colors",
                  "hover:text-primary hover:underline underline-offset-4",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                )}
                onClick={() => setCreditsOpen(true)}
                aria-haspopup="dialog"
                aria-label={t("header.openCreditsAria")}
              >
                {t("header.appTitle")}
              </button>
              <LocaleSwitcher />
              <ThemeToggle />
            </div>
            <div className="lg:hidden">
              <PlaybackTransport
                variant="mobile"
                toolbarBtnDisabled={playbackToolbar}
                playChartButtonText={playChartButtonText}
              />
            </div>
          </CardHeader>
        </Card>
      </header>

      <div
        id="loading-banner"
        className="hidden"
        role="status"
        aria-live="polite"
        aria-hidden="true"
      >
        {t("loadingBanner.loading")}
      </div>

      <div className="app-layout flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden lg:flex-row lg:items-stretch">
        <aside
          className={cn(
            "chart-mobile-sheet flex min-h-0 flex-col overflow-hidden border-border bg-card border-e",
            "lg:transition-[width] lg:duration-200 lg:ease-out",
            libraryExpanded ? "lg:w-64" : "lg:w-11",
            "max-lg:fixed max-lg:inset-0 max-lg:z-50 max-lg:w-full max-lg:max-w-none",
            mobilePanel === "songs" && mobilePanelVisible
              ? "max-lg:translate-y-0 max-lg:opacity-100 max-lg:pointer-events-auto"
              : mobilePanel === "songs" && !mobilePanelVisible
                ? "max-lg:pointer-events-auto max-lg:translate-y-full max-lg:opacity-0"
                : "max-lg:pointer-events-none max-lg:translate-y-full max-lg:opacity-0",
            "lg:pointer-events-auto lg:static lg:inset-auto lg:z-auto lg:translate-x-0 lg:translate-y-0 lg:opacity-100",
            "lg:flex",
          )}
          aria-label={t("panels.songLibraryAria")}
          onTransitionEnd={onLibrarySheetTransitionEnd}
        >
          <div
            className={cn(
              sidePanelHeaderRow,
              libraryExpanded ? "justify-between" : "justify-center",
            )}
          >
            {libraryExpanded ? (
              <span className={sidePanelHeaderTitle}>
                {t("panels.libraryTitle")}
              </span>
            ) : null}
            {mobilePanel === "songs" ? (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="shrink-0 lg:hidden"
                onClick={startCloseMobilePanel}
              >
                {t("panels.done")}
              </Button>
            ) : null}
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="shrink-0 max-lg:hidden"
              onClick={() => setLibraryExpanded((v) => !v)}
              aria-expanded={libraryExpanded}
              aria-label={
                libraryExpanded
                  ? t("panels.collapseLibrary")
                  : t("panels.expandLibrary")
              }
            >
              {libraryExpanded ? (
                <ChevronLeft
                  className={cn("size-4", "rtl:-scale-x-100")}
                  aria-hidden
                />
              ) : (
                <Library className="size-4" aria-hidden />
              )}
            </Button>
          </div>
          <div
            className={cn(
              "min-h-0 flex-1 overflow-y-auto overscroll-contain p-3",
              !libraryExpanded && "hidden",
            )}
          >
            <SongLibrarySection toolbarBtnDisabled={songToolbar} />
          </div>
        </aside>

        <main
          className={cn(
            "layout-chart-main flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden",
            "pb-[calc(5rem+env(safe-area-inset-bottom,0px))] lg:pb-0",
          )}
        >
          <div
            id="chartMainScroll"
            className={cn(
              "chart-wrap flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto overflow-x-hidden overscroll-contain",
            )}
          >
            <div className="chart-head" id="chartHead" />
            <div
              id="metronomeCountIn"
              dir="ltr"
              className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center p-8 sm:p-12"
              hidden
              aria-live="polite"
            >
              <div
                className="pointer-events-auto absolute inset-0 bg-transparent"
                aria-hidden="true"
              />
              <div
                className="metronome-count-in-dialog-content pointer-events-auto relative z-10 max-w-[min(100%,48rem)]"
                role="dialog"
                aria-modal="true"
                aria-label={t("chart.countInMetronomeAria")}
              >
                <fieldset
                  className="metronome-dots m-0 min-w-0 border-0 p-0"
                  id="metronomeDots"
                  aria-label={t("chart.countInBeatsAria")}
                />
              </div>
            </div>
            <MeasuresImperativeRegion />
            <div className="row-add">
              <Button
                id="addMeasure"
                type="button"
                variant="secondary"
                size="sm"
              >
                {t("chart.addMeasure")}
              </Button>
            </div>
            <p className="warn-inline" id="drumWarn" hidden />
            <div className="status-below-chart px-3 pb-2 lg:hidden">
              <div id="status" />
            </div>
          </div>
        </main>

        <aside
          className={cn(
            "chart-mobile-sheet layout-control-rail flex min-h-0 w-full min-w-0 max-w-none shrink-0 flex-col overflow-hidden border-border border-s bg-background lg:bg-muted/50",
            "lg:transition-[width] lg:duration-200 lg:ease-out",
            songOptionsExpanded
              ? "lg:w-[min(22rem,32vw)] lg:max-w-md"
              : "lg:w-11 lg:max-w-none",
            "max-lg:fixed max-lg:inset-0 max-lg:z-50 max-lg:max-w-none max-lg:overflow-hidden",
            mobilePanel === "mix" && mobilePanelVisible
              ? "max-lg:translate-y-0 max-lg:opacity-100 max-lg:pointer-events-auto"
              : mobilePanel === "mix" && !mobilePanelVisible
                ? "max-lg:pointer-events-auto max-lg:translate-y-full max-lg:opacity-0"
                : "max-lg:pointer-events-none max-lg:translate-y-full max-lg:opacity-0",
            "lg:pointer-events-auto lg:static lg:inset-auto lg:z-auto lg:translate-x-0 lg:translate-y-0 lg:opacity-100",
            "lg:flex",
          )}
          aria-label={t("panels.playbackMixAria")}
          onTransitionEnd={onMixSheetTransitionEnd}
        >
          <div className={cn(sidePanelHeaderRow, "justify-between lg:hidden")}>
            <span className={sidePanelHeaderTitle}>
              {t("panels.songOptionsTitle")}
            </span>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="shrink-0"
              onClick={startCloseMobilePanel}
            >
              {t("panels.done")}
            </Button>
          </div>
          <div
            className={cn(
              sidePanelHeaderRow,
              "hidden lg:flex",
              songOptionsExpanded ? "justify-between" : "justify-center",
            )}
          >
            {songOptionsExpanded ? (
              <span className={sidePanelHeaderTitle}>
                {t("panels.songOptionsTitle")}
              </span>
            ) : null}
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="shrink-0"
              onClick={() => setSongOptionsExpanded((v) => !v)}
              aria-expanded={songOptionsExpanded}
              aria-label={
                songOptionsExpanded
                  ? t("panels.collapseSongOptions")
                  : t("panels.expandSongOptions")
              }
            >
              {songOptionsExpanded ? (
                <ChevronRight
                  className={cn("size-4", "rtl:-scale-x-100")}
                  aria-hidden
                />
              ) : (
                <SlidersHorizontal className="size-4" aria-hidden />
              )}
            </Button>
          </div>
          <div
            className={cn(
              "control-rail-inner flex min-h-0 flex-1 flex-col gap-3 p-3 sm:p-4",
              !songOptionsExpanded && "lg:gap-2 lg:p-2",
            )}
          >
            <div
              className={cn(
                "max-lg:hidden",
                !songOptionsExpanded &&
                  "lg:flex lg:flex-col lg:items-center lg:gap-2 lg:[&_.playback-transport]:flex-col lg:[&_.playback-transport]:items-center",
              )}
            >
              <PlaybackTransport
                toolbarBtnDisabled={playbackToolbar}
                playChartButtonText={playChartButtonText}
                railDesktopExpanded={songOptionsExpanded}
              />
            </div>
            <div
              className={cn(
                "control-rail-scroll min-h-0 w-full min-w-0 flex-1 overflow-y-auto overscroll-contain pe-1 pb-3",
                !songOptionsExpanded && "lg:hidden",
              )}
            >
              <ArrangementMixFields />
              <div
                id="status-rail"
                className={cn(
                  "status-in-rail shrink-0",
                  !songOptionsExpanded && "lg:hidden",
                )}
              />
            </div>
          </div>
        </aside>
      </div>

      <nav
        className="mobile-bottom-nav fixed inset-x-0 bottom-0 z-40 flex gap-1 border-t border-border bg-card/95 px-2 pt-2 backdrop-blur-md lg:hidden"
        style={{
          paddingBottom: "max(0.5rem, env(safe-area-inset-bottom, 0px))",
        }}
        aria-label={t("panels.chartSectionsNavAria")}
      >
        <Button
          type="button"
          variant="ghost"
          className="mobile-nav-tile h-auto flex-1 flex-col gap-1 py-3 text-xs font-medium"
          onClick={() => openMobilePanel("mix")}
        >
          <SlidersHorizontal className="size-5 opacity-90" aria-hidden />
          {t("panels.mobileSongOptions")}
        </Button>
        <Button
          type="button"
          variant="ghost"
          className="mobile-nav-tile h-auto flex-1 flex-col gap-1 py-3 text-xs font-medium"
          onClick={() => {
            setLibraryExpanded(true);
            openMobilePanel("songs");
          }}
        >
          <Library className="size-5 opacity-90" aria-hidden />
          {t("panels.mobileSongsExport")}
        </Button>
      </nav>

      <Dialog open={creditsOpen} onOpenChange={setCreditsOpen}>
        <DialogContent className="min-[765px]:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-center">
              {t("credits.title")}
            </DialogTitle>
            <DialogDescription asChild>
              <div className="grid gap-4 pt-1 text-center text-muted-foreground">
                <p className="text-sm leading-relaxed">
                  {t("credits.madeWithPrefix")}{" "}
                  <a
                    href="https://github.com/nimah79"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium text-foreground underline decoration-primary underline-offset-4 hover:text-primary"
                  >
                    NimaH79
                  </a>
                </p>
                <div className="flex justify-center">
                  <a
                    href="https://github.com/nimah79/backing-track-maker"
                    target="_blank"
                    rel="noopener noreferrer"
                    title={t("credits.githubProjectTitle")}
                    aria-label={t("credits.githubProjectAria")}
                    className="rounded-md text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                  >
                    <Github className="size-6 shrink-0" aria-hidden />
                  </a>
                </div>
              </div>
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="secondary">
                {t("credits.close")}
              </Button>
            </DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={exportMp3Open} onOpenChange={setExportMp3Open}>
        <DialogContent className="min-[765px]:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("exportMp3.title")}</DialogTitle>
            <DialogDescription>{t("exportMp3.description")}</DialogDescription>
          </DialogHeader>
          <div className="flex items-start gap-2 text-sm text-foreground">
            <Checkbox
              nativeInputId="exportMp3IncludeMetronome"
              className="mt-0.5 shrink-0"
              title={t("exportMp3.includeMetronomeTitle")}
            />
            <Label
              htmlFor={checkboxNativeTriggerId("exportMp3IncludeMetronome")}
              className="cursor-pointer text-start leading-snug font-normal"
            >
              {t("exportMp3.includeMetronomeLabel")}
            </Label>
          </div>
          <DialogFooter>
            <DialogClose asChild>
              <Button id="export-mp3-cancel" type="button" variant="secondary">
                {t("dialogs.cancel")}
              </Button>
            </DialogClose>
            <Button id="export-mp3-confirm" type="button">
              {t("dialogs.export")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={songTitleDialog.open}
        onOpenChange={onSongTitleDialogOpenChange}
      >
        <DialogContent className="min-[765px]:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {songTitleDialog.mode === "new"
                ? t("songTitle.newTitle")
                : t("songTitle.saveTitle")}
            </DialogTitle>
            <DialogDescription>
              {songTitleDialog.mode === "new"
                ? t("songTitle.newDescription")
                : t("songTitle.saveDescription")}
            </DialogDescription>
          </DialogHeader>
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              commitSongTitleDialogFromDom();
            }}
          >
            <div className="grid gap-3">
              <div className="grid gap-2">
                <Label htmlFor="song-title-dialog-title">
                  {t("songTitle.fieldTitle")}
                </Label>
                <Input
                  id="song-title-dialog-title"
                  value={songTitleDialog.title}
                  onChange={(e) =>
                    setSongTitleDialog((prev) => ({
                      ...prev,
                      title: e.target.value,
                    }))
                  }
                  autoComplete="off"
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="song-title-dialog-composer">
                  {t("songTitle.fieldComposer")}
                </Label>
                <Input
                  id="song-title-dialog-composer"
                  value={songTitleDialog.composer}
                  onChange={(e) =>
                    setSongTitleDialog((prev) => ({
                      ...prev,
                      composer: e.target.value,
                    }))
                  }
                  autoComplete="off"
                />
              </div>
            </div>
            <DialogFooter>
              <DialogClose asChild>
                <Button
                  id="song-title-dialog-cancel"
                  type="button"
                  variant="secondary"
                >
                  {t("dialogs.cancel")}
                </Button>
              </DialogClose>
              <Button id="song-title-dialog-confirm" type="submit">
                {t("dialogs.save")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={importOpen} onOpenChange={setImportOpen}>
        <DialogContent className="min-[765px]:max-w-lg">
          <DialogHeader>
            <DialogTitle>{t("import.title")}</DialogTitle>
            <DialogDescription>{t("import.description")}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            <Label htmlFor="import-url-field">{t("import.urlLabel")}</Label>
            <Textarea
              id="import-url-field"
              rows={5}
              placeholder={t("import.urlPlaceholder")}
              className="font-mono text-xs"
            />
          </div>
          <DialogFooter>
            <DialogClose asChild>
              <Button id="import-cancel" type="button" variant="secondary">
                {t("dialogs.cancel")}
              </Button>
            </DialogClose>
            <Button id="import-confirm" type="button">
              {t("dialogs.import")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={exportOpen} onOpenChange={onExportOpenChange}>
        <DialogContent className="max-h-[90vh] overflow-y-auto min-[765px]:max-w-lg">
          <DialogHeader>
            <DialogTitle>{t("exportIreal.title")}</DialogTitle>
            <DialogDescription>
              {t("exportIreal.description")}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            <Label htmlFor="export-song-search">
              {t("exportIreal.filterSongsLabel")}
            </Label>
            <Input
              id="export-song-search"
              type="search"
              placeholder={t("chartControls.selectSearchPlaceholder")}
              className="w-full"
              autoComplete="off"
            />
          </div>
          <div id="export-song-checkboxes" className="export-check-list" />
          <div className="flex flex-wrap gap-2">
            <Button
              id="export-select-my"
              type="button"
              variant="secondary"
              size="sm"
            >
              {t("exportIreal.selectMyLibrary")}
            </Button>
            <Button
              id="export-select-all"
              type="button"
              variant="secondary"
              size="sm"
            >
              {t("dialogs.selectAll")}
            </Button>
            <Button
              id="export-select-none"
              type="button"
              variant="secondary"
              size="sm"
            >
              {t("dialogs.clear")}
            </Button>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="export-url-output">
              {t("exportIreal.urlLabel")}
            </Label>
            <Textarea
              id="export-url-output"
              rows={4}
              readOnly
              className="font-mono text-xs"
            />
          </div>
          <DialogFooter className="gap-2 sm:justify-between">
            <div className="flex flex-wrap gap-2">
              <Button id="export-generate" type="button" variant="secondary">
                {t("dialogs.generate")}
              </Button>
              <Button id="export-copy" type="button" variant="secondary">
                {t("dialogs.copy")}
              </Button>
            </div>
            <DialogClose asChild>
              <Button id="export-close" type="button" variant="secondary">
                {t("dialogs.close")}
              </Button>
            </DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {appInitOverlay.visible ? (
        <div
          className="fixed inset-0 z-200 flex flex-col items-center justify-center gap-5 bg-background px-6 text-center shadow-[inset_0_0_0_1px_var(--border)]"
          role="status"
          aria-live="polite"
          aria-busy={!appInitOverlay.isError}
        >
          <p
            className={cn(
              "max-w-md text-pretty text-sm leading-relaxed whitespace-pre-wrap",
              appInitOverlay.isError
                ? "text-destructive"
                : "text-muted-foreground",
            )}
          >
            {appInitOverlay.message}
          </p>
          {appInitOverlay.isError ? (
            <Button
              type="button"
              variant="secondary"
              onClick={() => window.location.reload()}
            >
              {t("overlay.reload")}
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
