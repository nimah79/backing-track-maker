"use client";

import { useEffect, useState } from "react";
import { ChartBridgeSlider } from "@/components/chart-bridge-slider";
import {
  chartSelectTriggerId,
  ToolbarSelectBridge,
} from "@/components/toolbar-select-bridge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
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
import {
  attachChordChartApp,
  setChordChartUiBridge,
  syncExportDialogCheckboxes,
} from "@/lib/chord-chart/chart-app";

export function ChordChartClient() {
  const [importOpen, setImportOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [exportMp3Open, setExportMp3Open] = useState(false);
  const [toolbarBtnDisabled, setToolbarBtnDisabled] = useState({
    playChart: true,
    stopChart: true,
    exportMp3: true,
    deleteSong: true,
  });
  const [playChartButtonText, setPlayChartButtonText] = useState("Play chart");

  useEffect(() => {
    setChordChartUiBridge({
      openImportDialog: () => setImportOpen(true),
      closeImportDialog: () => setImportOpen(false),
      openExportDialog: () => setExportOpen(true),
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
    });
    attachChordChartApp();
    return () => setChordChartUiBridge(null);
  }, []);

  useEffect(() => {
    if (!exportOpen) return;
    let cancelled = false;
    let attempts = 0;
    const run = () => {
      if (cancelled) return;
      if (syncExportDialogCheckboxes()) return;
      attempts += 1;
      if (attempts > 40) return;
      window.setTimeout(run, 0);
    };
    run();
    return () => {
      cancelled = true;
    };
  }, [exportOpen]);

  return (
    <div className="chart-page min-h-screen">
      <header>
        <Card className="rounded-none border-x-0 border-t-0 shadow-none">
          <CardHeader className="px-5 py-4">
            <CardTitle className="text-lg">Backing Track Maker</CardTitle>
          </CardHeader>
        </Card>
      </header>

      <div
        id="loading-banner"
        role="status"
        aria-live="polite"
        aria-busy="true"
      >
        Loading…
      </div>

      <div className="toolbar">
        <div className="field">
          <Label htmlFor="tempo" className="text-xs uppercase tracking-wide">
            Tempo (BPM)
          </Label>
          <Input
            type="number"
            id="tempo"
            min={20}
            max={400}
            defaultValue={120}
            className="w-[4.5rem]"
          />
        </div>
        <div className="field">
          <Label
            htmlFor={chartSelectTriggerId("timeSig")}
            className="text-xs uppercase tracking-wide"
          >
            Time signature
          </Label>
          <ToolbarSelectBridge id="timeSig" aria-label="Time signature" />
        </div>
        <div className="field">
          <Label
            htmlFor={chartSelectTriggerId("keySig")}
            className="text-xs uppercase tracking-wide"
          >
            Key
          </Label>
          <ToolbarSelectBridge id="keySig" aria-label="Key" />
        </div>
        <div className="field">
          <Label
            htmlFor={chartSelectTriggerId("styleSel")}
            className="text-xs uppercase tracking-wide"
          >
            Style
          </Label>
          <ToolbarSelectBridge id="styleSel" aria-label="Style" />
        </div>
        <div className="field field-song">
          <Label
            htmlFor={chartSelectTriggerId("songSelect")}
            className="text-xs uppercase tracking-wide"
          >
            Song
          </Label>
          <ToolbarSelectBridge
            id="songSelect"
            triggerClassName="min-w-[11rem] max-w-[20rem]"
            title="Bundle (read-only) and My library (saved in this browser)"
            aria-label="Song"
          />
        </div>
        <div className="field">
          <Label
            htmlFor="songRepeats"
            className="text-xs uppercase tracking-wide"
          >
            Song repeats
          </Label>
          <Input
            type="number"
            id="songRepeats"
            min={1}
            max={32}
            defaultValue={1}
            title="Play the whole chart this many times"
            className="w-[4.5rem]"
          />
        </div>
        <div className="field">
          <Label
            htmlFor={chartSelectTriggerId("chordInstrument")}
            className="text-xs uppercase tracking-wide"
          >
            Chord instrument
          </Label>
          <ToolbarSelectBridge
            id="chordInstrument"
            title="SoundFont preset for harmony / comping (MIDI channel 1)"
            aria-label="Chord instrument"
          />
        </div>
        <div className="field field-range">
          <Label htmlFor="chordVol" className="text-xs uppercase tracking-wide">
            Chord volume
          </Label>
          <ChartBridgeSlider
            id="chordVol"
            min={0}
            max={100}
            defaultValue={51}
            title="SoundFont guitar output level"
          />
          <span className="range-readout" id="chordVolOut" aria-hidden="true" />
        </div>
        <div className="field field-range">
          <Label htmlFor="drumVol" className="text-xs uppercase tracking-wide">
            Drum volume
          </Label>
          <ChartBridgeSlider
            id="drumVol"
            min={0}
            max={100}
            defaultValue={65}
            title="Drum loop output level"
          />
          <span className="range-readout" id="drumVolOut" aria-hidden="true" />
        </div>
        <div className="field">
          <Label
            htmlFor={chartSelectTriggerId("bassInstrument")}
            className="text-xs uppercase tracking-wide"
          >
            Bass instrument
          </Label>
          <ToolbarSelectBridge
            id="bassInstrument"
            title="SoundFont preset for bass line (MIDI channel 2)"
            aria-label="Bass instrument"
          />
        </div>
        <div className="field field-range">
          <Label htmlFor="bassVol" className="text-xs uppercase tracking-wide">
            Bass line
          </Label>
          <ChartBridgeSlider
            id="bassVol"
            min={0}
            max={100}
            defaultValue={55}
            title="Electric bass output level (separate from chord volume)"
          />
          <span className="range-readout" id="bassVolOut" aria-hidden="true" />
        </div>
        <div className="field field-range">
          <Label htmlFor="bassLen" className="text-xs uppercase tracking-wide">
            Bass note length
          </Label>
          <ChartBridgeSlider
            id="bassLen"
            min={5}
            max={400}
            defaultValue={45}
            title="How long each bass note sustains as a fraction of the beat (up to 400%; may extend across beats within the bar)"
          />
          <span className="range-readout" id="bassLenOut" aria-hidden="true" />
        </div>
        <div className="field field-range">
          <Label htmlFor="chordLen" className="text-xs uppercase tracking-wide">
            Chord length
          </Label>
          <ChartBridgeSlider
            id="chordLen"
            min={5}
            max={400}
            defaultValue={80}
            title="How long each chord rings as a fraction of the beat (up to 400%; short = staccato; may extend across beats within the bar)"
          />
          <span className="range-readout" id="chordLenOut" aria-hidden="true" />
        </div>
        <div className="field field-embellish">
          <div className="flex items-center gap-2">
            <Checkbox
              nativeInputId="embellishOn"
              title="When on, about 15% of measures (at random) use a sus2/sus4 voicing or add9/add6-style color on their chords."
            />
            <Label
              htmlFor={checkboxNativeTriggerId("embellishOn")}
              className="cursor-pointer text-sm leading-none font-normal text-foreground"
            >
              Chord embellishment
            </Label>
          </div>
        </div>
        <div className="song-actions">
          <Button
            id="btnNewSong"
            type="button"
            variant="secondary"
            size="sm"
            title="Save the current chart as a new song in your library"
          >
            New song
          </Button>
          <Button
            id="btnSaveSong"
            type="button"
            variant="secondary"
            size="sm"
            title="Update the selected library song from the current chart"
          >
            Save
          </Button>
          <Button
            id="btnDeleteSong"
            type="button"
            variant="destructive"
            size="sm"
            disabled={toolbarBtnDisabled.deleteSong}
            title="Remove the selected song from your library"
          >
            Delete
          </Button>
          <Button
            id="btnImportIreal"
            type="button"
            variant="secondary"
            size="sm"
            title="Add tunes from an irealbook:// or irealb:// link"
          >
            Import URL
          </Button>
          <Button
            id="btnExportIreal"
            type="button"
            variant="secondary"
            size="sm"
            title="Build an irealbook:// link for one or more songs"
          >
            Export URL
          </Button>
          <Button
            id="btnExportMp3"
            type="button"
            variant="secondary"
            size="sm"
            disabled={toolbarBtnDisabled.exportMp3}
            title="Render the current chart to MP3; optional count-in metronome in the export dialog"
          >
            Export MP3
          </Button>
        </div>
        <div className="actions flex gap-2">
          <Button
            id="playChart"
            type="button"
            disabled={toolbarBtnDisabled.playChart}
          >
            {playChartButtonText}
          </Button>
          <Button
            id="stopChart"
            type="button"
            variant="secondary"
            disabled={toolbarBtnDisabled.stopChart}
          >
            Stop
          </Button>
        </div>
      </div>

      <div className="chart-wrap">
        <div className="chart-head" id="chartHead" />
        <div
          id="metronomeCountIn"
          className="metronome-count-in"
          hidden
          aria-live="polite"
        >
          <span className="metronome-count-in-label">Count in</span>
          <fieldset
            className="metronome-dots m-0 min-w-0 border-0 p-0"
            id="metronomeDots"
            aria-label="Count in beats"
          />
        </div>
        <section
          id="measures"
          className="staff-sheet"
          aria-label="Chord chart measures"
        />
        <div className="row-add">
          <Button id="addMeasure" type="button" variant="secondary" size="sm">
            + Measure
          </Button>
        </div>
        <p className="warn-inline" id="drumWarn" hidden />
      </div>

      <div id="status" />

      <Dialog open={exportMp3Open} onOpenChange={setExportMp3Open}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Export MP3</DialogTitle>
            <DialogDescription>
              Rendering can take a moment for long charts.
            </DialogDescription>
          </DialogHeader>
          <div className="flex items-start gap-2 text-sm text-foreground">
            <Checkbox
              nativeInputId="exportMp3IncludeMetronome"
              className="mt-0.5 shrink-0"
              title="Prepend the same count-in clicks as when playing live before the rendered chart audio."
            />
            <Label
              htmlFor={checkboxNativeTriggerId("exportMp3IncludeMetronome")}
              className="cursor-pointer text-left leading-snug font-normal"
            >
              Include count-in metronome before the chart (same length as live
              play)
            </Label>
          </div>
          <DialogFooter>
            <DialogClose asChild>
              <Button id="export-mp3-cancel" type="button" variant="secondary">
                Cancel
              </Button>
            </DialogClose>
            <Button id="export-mp3-confirm" type="button">
              Export
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={importOpen} onOpenChange={setImportOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Import iReal URL</DialogTitle>
            <DialogDescription>
              Paste one <code>irealbook://…</code> or <code>irealb://…</code>{" "}
              link. Every tune in the playlist is added to{" "}
              <strong>My library</strong>.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            <Label htmlFor="import-url-field">URL</Label>
            <Textarea
              id="import-url-field"
              rows={5}
              placeholder="irealbook://… or irealb://…"
              className="font-mono text-xs"
            />
          </div>
          <DialogFooter>
            <DialogClose asChild>
              <Button id="import-cancel" type="button" variant="secondary">
                Cancel
              </Button>
            </DialogClose>
            <Button id="import-confirm" type="button">
              Import
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={exportOpen} onOpenChange={setExportOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Export iReal URL</DialogTitle>
            <DialogDescription>
              Choose tunes, then copy the link (opens in iReal Pro / compatible
              apps).
            </DialogDescription>
          </DialogHeader>
          <div id="export-song-checkboxes" className="export-check-list" />
          <div className="flex flex-wrap gap-2">
            <Button
              id="export-select-my"
              type="button"
              variant="secondary"
              size="sm"
            >
              Select my library
            </Button>
            <Button
              id="export-select-all"
              type="button"
              variant="secondary"
              size="sm"
            >
              Select all
            </Button>
            <Button
              id="export-select-none"
              type="button"
              variant="secondary"
              size="sm"
            >
              Clear
            </Button>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="export-url-output">URL</Label>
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
                Generate
              </Button>
              <Button id="export-copy" type="button" variant="secondary">
                Copy
              </Button>
            </div>
            <DialogClose asChild>
              <Button id="export-close" type="button" variant="secondary">
                Close
              </Button>
            </DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
