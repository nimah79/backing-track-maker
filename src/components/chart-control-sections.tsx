"use client";

import {
  FileAudio,
  FilePlus,
  Link2,
  Loader2,
  Pause,
  Play,
  Save,
  Share2,
  Square,
  Trash2,
} from "lucide-react";
import { ChartBridgeSlider } from "@/components/chart-bridge-slider";
import {
  chartSelectTriggerId,
  ToolbarSelectBridge,
} from "@/components/toolbar-select-bridge";
import { Button } from "@/components/ui/button";
import { Checkbox, checkboxNativeTriggerId } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useI18n } from "@/i18n/context";
import { cn } from "@/lib/utils";

export type PlaybackToolbarState = {
  playChart: boolean;
  stopChart: boolean;
};

export type SongLibraryToolbarState = {
  deleteSong: boolean;
  exportMp3: boolean;
};

const libraryActionBtnFull =
  "flex !h-auto min-h-[4.25rem] w-full flex-col items-center justify-center gap-1.5 whitespace-normal px-2 py-3 text-center text-xs font-medium leading-snug [&_svg]:size-5 [&_svg]:shrink-0";
const libraryActionBtnHalf =
  "flex !h-auto min-h-[4.25rem] min-w-0 flex-1 flex-col items-center justify-center gap-1.5 whitespace-normal px-2 py-3 text-center text-xs font-medium leading-snug [&_svg]:size-5 [&_svg]:shrink-0";

function PlayTransportIcon({ label }: { label: string }) {
  const { t } = useI18n();
  if (label === t("transport.loading")) {
    return <Loader2 className="animate-spin" aria-hidden />;
  }
  if (label === t("transport.pause")) {
    return <Pause className="fill-current" aria-hidden />;
  }
  return <Play className="fill-current" aria-hidden />;
}

const railDesktopExpandedBtn =
  "flex !h-auto min-h-[4.5rem] min-w-0 flex-1 flex-col items-center justify-center gap-2 whitespace-normal px-3 py-4 text-center text-sm font-semibold leading-snug [&_svg]:size-6 [&_svg]:shrink-0";

export function PlaybackTransport({
  toolbarBtnDisabled,
  playChartButtonText,
  variant = "rail",
  /** Desktop rail only: wide labeled row when the song options panel is expanded. */
  railDesktopExpanded = false,
}: {
  toolbarBtnDisabled: PlaybackToolbarState;
  playChartButtonText: string;
  /** `mobile` uses distinct ids so the chart app can wire both header and rail transports. */
  variant?: "rail" | "mobile";
  railDesktopExpanded?: boolean;
}) {
  const { t } = useI18n();
  const playId = variant === "mobile" ? "playChartMobile" : "playChart";
  const stopId = variant === "mobile" ? "stopChartMobile" : "stopChart";
  const stopLabel = t("transport.stop");

  if (variant === "rail" && railDesktopExpanded) {
    return (
      <div className="playback-transport flex w-full min-w-0 gap-2">
        <Button
          id={playId}
          type="button"
          className={railDesktopExpandedBtn}
          disabled={toolbarBtnDisabled.playChart}
          aria-label={playChartButtonText}
          title={playChartButtonText}
        >
          <PlayTransportIcon label={playChartButtonText} />
          <span>{playChartButtonText}</span>
        </Button>
        <Button
          id={stopId}
          type="button"
          variant="secondary"
          className={railDesktopExpandedBtn}
          disabled={toolbarBtnDisabled.stopChart}
          aria-label={stopLabel}
          title={stopLabel}
        >
          <Square className="fill-current" aria-hidden />
          <span>{stopLabel}</span>
        </Button>
      </div>
    );
  }

  return (
    <div className="playback-transport flex flex-wrap gap-2">
      <Button
        id={playId}
        type="button"
        size="icon"
        disabled={toolbarBtnDisabled.playChart}
        aria-label={playChartButtonText}
        title={playChartButtonText}
      >
        <PlayTransportIcon label={playChartButtonText} />
      </Button>
      <Button
        id={stopId}
        type="button"
        variant="secondary"
        size="icon"
        disabled={toolbarBtnDisabled.stopChart}
        aria-label={stopLabel}
        title={stopLabel}
      >
        <Square className="fill-current" aria-hidden />
      </Button>
    </div>
  );
}

export function ArrangementMixFields() {
  const { t } = useI18n();
  return (
    <div className="control-fields-stack flex w-full min-w-0 flex-col gap-3 [&>.field]:w-full [&>.field]:min-w-0">
      <div className="field">
        <Label htmlFor="tempo" className="text-xs uppercase tracking-wide">
          {t("chartControls.tempo")}
        </Label>
        <Input
          type="number"
          id="tempo"
          min={20}
          max={400}
          defaultValue={120}
          className="w-full min-w-0"
        />
      </div>
      <div className="field">
        <Label
          htmlFor={chartSelectTriggerId("timeSig")}
          className="text-xs uppercase tracking-wide"
        >
          {t("chartControls.timeSignature")}
        </Label>
        <ToolbarSelectBridge
          id="timeSig"
          triggerClassName="w-full"
          aria-label={t("chartControls.timeSignatureAria")}
        />
      </div>
      <div className="field">
        <Label
          htmlFor={chartSelectTriggerId("keySig")}
          className="text-xs uppercase tracking-wide"
        >
          {t("chartControls.key")}
        </Label>
        <ToolbarSelectBridge
          id="keySig"
          searchable
          triggerClassName="w-full"
          aria-label={t("chartControls.keyAria")}
        />
      </div>
      <div className="field">
        <Label
          htmlFor={chartSelectTriggerId("styleSel")}
          className="text-xs uppercase tracking-wide"
        >
          {t("chartControls.style")}
        </Label>
        <ToolbarSelectBridge
          id="styleSel"
          searchable
          triggerClassName="w-full"
          aria-label={t("chartControls.styleAria")}
        />
      </div>
      <div className="field">
        <Label
          htmlFor="songRepeats"
          className="text-xs uppercase tracking-wide"
        >
          {t("chartControls.songRepeats")}
        </Label>
        <Input
          type="number"
          id="songRepeats"
          min={1}
          max={32}
          defaultValue={1}
          title={t("chartControls.songRepeatsTitle")}
          className="w-full min-w-0"
        />
      </div>
      <div className="field">
        <Label
          htmlFor={chartSelectTriggerId("chordInstrument")}
          className="text-xs uppercase tracking-wide"
        >
          {t("chartControls.chordInstrument")}
        </Label>
        <ToolbarSelectBridge
          id="chordInstrument"
          triggerClassName="w-full"
          title={t("chartControls.chordInstrumentTitle")}
          aria-label={t("chartControls.chordInstrumentAria")}
        />
      </div>
      <div className="field field-range">
        <Label htmlFor="chordVol" className="text-xs uppercase tracking-wide">
          {t("chartControls.chordVolume")}
        </Label>
        <ChartBridgeSlider
          id="chordVol"
          min={0}
          max={100}
          defaultValue={51}
          title={t("chartControls.chordVolTitle")}
        />
        <span className="range-readout" id="chordVolOut" aria-hidden="true" />
      </div>
      <div className="field field-range">
        <Label htmlFor="drumVol" className="text-xs uppercase tracking-wide">
          {t("chartControls.drumVolume")}
        </Label>
        <ChartBridgeSlider
          id="drumVol"
          min={0}
          max={100}
          defaultValue={65}
          title={t("chartControls.drumVolTitle")}
        />
        <span className="range-readout" id="drumVolOut" aria-hidden="true" />
      </div>
      <div className="field">
        <Label
          htmlFor={chartSelectTriggerId("bassInstrument")}
          className="text-xs uppercase tracking-wide"
        >
          {t("chartControls.bassInstrument")}
        </Label>
        <ToolbarSelectBridge
          id="bassInstrument"
          triggerClassName="w-full"
          title={t("chartControls.bassInstrumentTitle")}
          aria-label={t("chartControls.bassInstrumentAria")}
        />
      </div>
      <div className="field field-range">
        <Label htmlFor="bassVol" className="text-xs uppercase tracking-wide">
          {t("chartControls.bassLine")}
        </Label>
        <ChartBridgeSlider
          id="bassVol"
          min={0}
          max={100}
          defaultValue={55}
          title={t("chartControls.bassVolTitle")}
        />
        <span className="range-readout" id="bassVolOut" aria-hidden="true" />
      </div>
      <div className="field field-range">
        <Label htmlFor="bassLen" className="text-xs uppercase tracking-wide">
          {t("chartControls.bassNoteLength")}
        </Label>
        <ChartBridgeSlider
          id="bassLen"
          min={5}
          max={400}
          defaultValue={45}
          title={t("chartControls.bassLenTitle")}
        />
        <span className="range-readout" id="bassLenOut" aria-hidden="true" />
      </div>
      <div className="field field-range">
        <Label htmlFor="chordLen" className="text-xs uppercase tracking-wide">
          {t("chartControls.chordLength")}
        </Label>
        <ChartBridgeSlider
          id="chordLen"
          min={5}
          max={400}
          defaultValue={80}
          title={t("chartControls.chordLenTitle")}
        />
        <span className="range-readout" id="chordLenOut" aria-hidden="true" />
      </div>
      <div className="field field-embellish">
        <div className="flex w-full min-w-0 items-center gap-2">
          <Checkbox
            nativeInputId="embellishOn"
            title={t("chartControls.embellishTitle")}
          />
          <Label
            htmlFor={checkboxNativeTriggerId("embellishOn")}
            className="cursor-pointer text-sm leading-none font-normal text-foreground"
          >
            {t("chartControls.embellishLabel")}
          </Label>
        </div>
      </div>
    </div>
  );
}

export function SongLibrarySection({
  toolbarBtnDisabled,
}: {
  toolbarBtnDisabled: SongLibraryToolbarState;
}) {
  const { t } = useI18n();
  return (
    <div className="song-library-stack flex flex-col gap-3">
      <div className="field w-full min-w-0">
        <Label
          htmlFor={chartSelectTriggerId("songSelect")}
          className="text-xs uppercase tracking-wide"
        >
          {t("chartControls.song")}
        </Label>
        <ToolbarSelectBridge
          id="songSelect"
          searchable
          triggerClassName="min-w-0 max-w-full w-full"
          title={t("chartControls.songTitle")}
          aria-label={t("chartControls.songAria")}
        />
      </div>
      <div className="song-actions flex w-full flex-col gap-2">
        <Button
          id="btnNewSong"
          type="button"
          variant="secondary"
          className={libraryActionBtnFull}
          title={t("chartControls.newSongTitle")}
        >
          <FilePlus aria-hidden />
          <span>{t("chartControls.newSong")}</span>
        </Button>
        <Button
          id="btnSaveSong"
          type="button"
          variant="secondary"
          className={libraryActionBtnFull}
          title={t("chartControls.saveTitle")}
        >
          <Save aria-hidden />
          <span>{t("chartControls.save")}</span>
        </Button>
        <Button
          id="btnDeleteSong"
          type="button"
          variant="destructive"
          className={cn(
            libraryActionBtnFull,
            toolbarBtnDisabled.deleteSong && "hidden",
          )}
          disabled={toolbarBtnDisabled.deleteSong}
          title={t("chartControls.deleteTitle")}
        >
          <Trash2 aria-hidden />
          <span>{t("chartControls.delete")}</span>
        </Button>
        <div className="flex w-full min-w-0 gap-2">
          <Button
            id="btnImportIreal"
            type="button"
            variant="secondary"
            className={libraryActionBtnHalf}
            title={t("chartControls.importUrlTitle")}
          >
            <Link2 aria-hidden />
            <span>{t("chartControls.importUrl")}</span>
          </Button>
          <Button
            id="btnExportIreal"
            type="button"
            variant="secondary"
            className={libraryActionBtnHalf}
            title={t("chartControls.exportUrlTitle")}
          >
            <Share2 aria-hidden />
            <span>{t("chartControls.exportUrl")}</span>
          </Button>
        </div>
        <Button
          id="btnExportMp3"
          type="button"
          variant="secondary"
          className={libraryActionBtnFull}
          disabled={toolbarBtnDisabled.exportMp3}
          title={t("chartControls.exportMp3Title")}
        >
          <FileAudio aria-hidden />
          <span>{t("chartControls.exportMp3")}</span>
        </Button>
      </div>
    </div>
  );
}
