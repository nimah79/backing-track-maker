/* Large legacy module: gradual typing; strict annotations would be a separate pass. */
// @ts-nocheck

import Chord from "@tonaljs/chord";
import Midi from "@tonaljs/midi";
import { createElement } from "react";
import { createRoot } from "react-dom/client";
import { toast } from "sonner";
import { SoundBankLoader, SpessaSynthProcessor } from "spessasynth_core";
import { AddSymbolSelect } from "@/components/add-symbol-select";
import { I18nProvider } from "@/i18n/context";
import { formatNumberForUi, localizeDigitRunsInString } from "@/i18n/format";
import { t } from "@/i18n/runtime";
import {
  SYMBOL_OPTIONS,
  symbolLabelForId,
} from "@/lib/chord-chart/measure-symbol-options";
import {
  BASS_INSTRUMENT_OPTIONS,
  CHORD_INSTRUMENT_OPTIONS,
  DEFAULT_BASS_PRESET,
  DEFAULT_CHORD_PRESET,
} from "@/lib/instrument-presets";
import {
  appMeasuresToIRealMusic,
  buildIRealbookUrl,
  decodeIRealHref,
  guessBpmFromStyle,
  iRealMeasuresToAppMeasures,
  iRealTsToTimeSig,
  matchStyleKey,
  parseIRealKey,
  parseIRealMeasuresOnly,
  splitPlainIRealPlaylist,
} from "@/lib/ireal-parser";
import { getLocaleSnapshot } from "@/lib/locale-preference";
import { audioBufferToMp3Blob } from "@/lib/mp3-export";
import {
  findPresetBySubstr,
  findPresetForInstrumentOption,
} from "@/lib/preset-resolve";

/** Radix/shadcn dialogs — replaces native `<dialog>`. */
export type ToolbarDisabledPatch = Partial<{
  playChart: boolean;
  stopChart: boolean;
  exportMp3: boolean;
  deleteSong: boolean;
  /** When set, React play button shows this label (avoids lost imperative updates). */
  playChartButtonText?: string;
}>;

export type AppInitOverlayPatch = {
  visible: boolean;
  message?: string;
  /** When true, show error styling and a recovery action in the shell UI. */
  isError?: boolean;
};

export type SongTitleDialogMode = "new" | "save-as";

export type ChordChartUiBridge = {
  openImportDialog: () => void;
  closeImportDialog: () => void;
  openExportDialog: () => void;
  closeExportDialog: () => void;
  openExportMp3Dialog: () => void;
  closeExportMp3Dialog: () => void;
  /** Keeps shadcn `<Button disabled>` in sync — React resets imperative `.disabled` on re-render. */
  patchToolbarDisabled?: (patch: ToolbarDisabledPatch) => void;
  /** Full-page init / error overlay in the React shell (slim `#loading-banner` stays hidden). */
  setAppInitOverlay?: (patch: AppInitOverlayPatch) => void;
  openSongTitleDialog?: (mode: SongTitleDialogMode) => void;
  closeSongTitleDialog?: () => void;
};

let chordChartUiBridge: ChordChartUiBridge | null = null;

/** Which flow opened the React song title / composer dialog (`null` when closed or idle). */
let pendingSongTitleDialog: SongTitleDialogMode | null = null;

/** Dialog actions live in Radix portals; nodes may not exist when `attachChordChartApp` runs. */
let chartDialogClickDelegationAttached = false;
let exportSongSearchListenerAttached = false;
let sf2LocaleChangeListener: (() => void) | null = null;

export function clearSongTitleDialogPending(): void {
  pendingSongTitleDialog = null;
}

export function setChordChartUiBridge(bridge: ChordChartUiBridge | null): void {
  chordChartUiBridge = bridge;
}

function notifyAppInitOverlay(
  visible: boolean,
  message?: string,
  isError = false,
) {
  chordChartUiBridge?.setAppInitOverlay?.({ visible, message, isError });
}

const SF2_FILE = "/assets/sounds/irealsounds-2024-8.sf2";
const BASS_LINE_CHANNEL = 1;
const RENDER_QUANTUM = 128;
const SPESSA_WORKLET_BUNDLE = "spessa-synth-processor.bundle.js";
const DRUM_MANIFEST = "assets/drum-manifest.json";
const METRONOME_COWBELL = "assets/sounds/metronome/cowbell.wav";
const METRONOME_RIM = "assets/sounds/metronome/rim.wav";
/** At or above this BPM, count in for two measures instead of one. */
const METRONOME_HIGH_TEMPO_BPM = 180;
const DEFAULT_IREAL_PLAYLIST = "assets/default-irealbook.url";
const SONG_LIBRARY_KEY = "sf2-song-library-v1";
const MIX_PREFS_KEY = "sf2-mix-prefs-v1";
/** UI 0–100 maps to these max gains (defaults ~0.28 / ~0.42 at 51 / 65). */
const CHORD_GAIN_MAX = 0.55;
const DRUM_GAIN_MAX = 0.65;
/** With an even beat count per bar, chance to use per-beat changing tones (e.g. A,C,E,A) instead of paired repeats (A,A,C,C). */
const BASS_WALK_CHANCE = 0.28;
/** UI 0–100 maps to max linear gain for the bass bus (separate from chord gain in the offline mix). */
const BASS_LINE_GAIN_MAX = 0.55;
const BASS_MIDI_LO = 33;
const BASS_MIDI_HI = 52;
/** When chord embellishment is on, each measure with chords has this chance to use a random embellishment. */
const EMBELLISH_MEASURE_CHANCE = 0.15;
/** Chord / bass length sliders: % of one beat (sustain may extend into later beats within the same bar). */
const NOTE_LEN_MIN_PCT = 5;
const NOTE_LEN_MAX_PCT = 400;

function clampNoteLenPct(n) {
  if (!Number.isFinite(n)) return null;
  return Math.max(NOTE_LEN_MIN_PCT, Math.min(NOTE_LEN_MAX_PCT, n));
}

/** Hidden `<input type="hidden">` often yields `valueAsNumber === NaN`; `??` does not substitute NaN. */
function inputFiniteNumber(
  el: HTMLInputElement | null | undefined,
  fallback: number,
) {
  if (!el) return fallback;
  const n = el.valueAsNumber;
  return Number.isFinite(n) ? n : fallback;
}

const TIME_SIGNATURES = [
  "2/2",
  "3/2",
  "2/4",
  "3/4",
  "4/4",
  "5/4",
  "6/4",
  "7/4",
  "3/8",
  "5/8",
  "6/8",
  "7/8",
  "9/8",
  "12/8",
];

const KEY_ROOTS = [
  "C",
  "Db",
  "D",
  "Eb",
  "E",
  "F",
  "Gb",
  "G",
  "Ab",
  "A",
  "Bb",
  "B",
];
/** Major + iReal-style minor (“D-”) for each root. */
const KEYS = KEY_ROOTS.flatMap((k) => [k, `${k}-`]);

/** Small inline SVGs (currentColor) for symbol chips */
const SYMBOL_ICONS = {
  repeatOneBar: () =>
    `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="12" cy="12" r="9"/><text x="12" y="15.5" text-anchor="middle" font-size="13" font-weight="800" fill="currentColor" stroke="none">%</text></svg>`,
  repeatTwoBars: () =>
    `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M3 4v16M21 4v16"/><text x="9" y="12" text-anchor="middle" font-size="9" font-weight="800" fill="currentColor" stroke="none">%</text><text x="15" y="19" text-anchor="middle" font-size="9" font-weight="800" fill="currentColor" stroke="none">%</text></svg>`,
  noChord: () =>
    `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="8"/><path d="M8 8l8 8M16 8l-8 8"/></svg>`,
  fermata: () =>
    `<svg viewBox="0 0 24 24" fill="currentColor"><ellipse cx="12" cy="8" rx="5" ry="3"/><path d="M12 11v7M9 18h6" stroke="currentColor" stroke-width="1.5" fill="none"/></svg>`,
  invisibleRoot: () =>
    `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M6 8h12M6 16h10" stroke-dasharray="4 3"/><circle cx="8" cy="8" r="2" fill="currentColor" stroke="none" opacity="0.25"/></svg>`,
  leftBarSingle: () =>
    `<svg viewBox="0 0 24 24"><path d="M10 4v16" stroke="currentColor" stroke-width="2"/></svg>`,
  rightBarSingle: () =>
    `<svg viewBox="0 0 24 24"><path d="M14 4v16" stroke="currentColor" stroke-width="2"/></svg>`,
  leftBarDouble: () =>
    `<svg viewBox="0 0 24 24"><path d="M9 4v16M12 4v16" stroke="currentColor" stroke-width="1.6"/></svg>`,
  rightBarDouble: () =>
    `<svg viewBox="0 0 24 24"><path d="M12 4v16M15 4v16" stroke="currentColor" stroke-width="1.6"/></svg>`,
  leftRepeat: () =>
    `<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="9" cy="8" r="1.3"/><circle cx="9" cy="16" r="1.3"/><path d="M12 4v16" stroke="currentColor" stroke-width="2" fill="none"/></svg>`,
  rightRepeat: () =>
    `<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="15" cy="8" r="1.3"/><circle cx="15" cy="16" r="1.3"/><path d="M12 4v16" stroke="currentColor" stroke-width="2" fill="none"/></svg>`,
  ending1: () =>
    `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M6 6v12"/><path d="M10 8h8M10 12h6"/><text x="13" y="11" font-size="9" font-weight="700" fill="currentColor" stroke="none">1</text></svg>`,
  ending2: () =>
    `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M6 6v12"/><text x="11" y="14" font-size="10" font-weight="700" fill="currentColor" stroke="none">2</text></svg>`,
  ending3: () =>
    `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M6 6v12"/><text x="11" y="14" font-size="10" font-weight="700" fill="currentColor" stroke="none">3</text></svg>`,
  endingOpen: () =>
    `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M6 6v12"/><path d="M10 9c2 0 4 1 4 3s-2 3-4 3"/></svg>`,
  rehearseA: () =>
    `<svg viewBox="0 0 24 24"><rect x="5" y="5" width="14" height="14" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><text x="12" y="16" text-anchor="middle" font-size="11" font-weight="800" fill="currentColor">A</text></svg>`,
  rehearseB: () =>
    `<svg viewBox="0 0 24 24"><rect x="5" y="5" width="14" height="14" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><text x="12" y="16" text-anchor="middle" font-size="11" font-weight="800" fill="currentColor">B</text></svg>`,
  rehearseC: () =>
    `<svg viewBox="0 0 24 24"><rect x="5" y="5" width="14" height="14" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><text x="12" y="16" text-anchor="middle" font-size="11" font-weight="800" fill="currentColor">C</text></svg>`,
  rehearseD: () =>
    `<svg viewBox="0 0 24 24"><rect x="5" y="5" width="14" height="14" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><text x="12" y="16" text-anchor="middle" font-size="11" font-weight="800" fill="currentColor">D</text></svg>`,
  rehearseIntro: () =>
    `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M4 12h4l2-6 2 12 2-8 2 4h4"/><title>Intro</title></svg>`,
  rehearseVerse: () =>
    `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M6 8h12M6 12h10M6 16h12"/></svg>`,
  rehearseCoda: () =>
    `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M7 4v16"/><path d="M7 7h6l3-2v8l-3-2H7"/></svg>`,
  rehearseSegno: () =>
    `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M12 4v16M8 8h8M8 16h8"/><circle cx="12" cy="12" r="2" fill="currentColor"/></svg>`,
  dcAlFine: () =>
    `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4"><text x="12" y="14" text-anchor="middle" font-size="8" font-weight="700" fill="currentColor" stroke="none">D.C.</text><text x="12" y="21" text-anchor="middle" font-size="6" fill="currentColor" stroke="none">al Fine</text></svg>`,
  dsAlFine: () =>
    `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4"><text x="12" y="14" text-anchor="middle" font-size="8" font-weight="700" fill="currentColor" stroke="none">D.S.</text><text x="12" y="21" text-anchor="middle" font-size="6" fill="currentColor" stroke="none">al Fine</text></svg>`,
  dcAlCoda: () =>
    `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4"><text x="12" y="13" text-anchor="middle" font-size="7.5" font-weight="700" fill="currentColor" stroke="none">D.C.</text><text x="12" y="21" text-anchor="middle" font-size="5.5" fill="currentColor" stroke="none">al Coda</text></svg>`,
  dsAlCoda: () =>
    `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4"><text x="12" y="13" text-anchor="middle" font-size="7.5" font-weight="700" fill="currentColor" stroke="none">D.S.</text><text x="12" y="21" text-anchor="middle" font-size="5.5" fill="currentColor" stroke="none">al Coda</text></svg>`,
  fine: () =>
    `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><text x="12" y="16" text-anchor="middle" font-size="11" font-style="italic" font-weight="600" fill="currentColor" stroke="none">fine</text></svg>`,
};

function symbolIconHtml(id) {
  const fn = SYMBOL_ICONS[id];
  return fn ? fn() : "";
}

const SYMBOL_BY_ID = new Map(SYMBOL_OPTIONS.map((s) => [s.id, s]));

/** @type {Map<number, import('react-dom/client').Root>} */
const addSymbolRoots = new Map();

function disposeAddSymbolSelectRoots() {
  for (const root of addSymbolRoots.values()) {
    try {
      root.unmount();
    } catch (_) {}
  }
  addSymbolRoots.clear();
}

function mountAddSymbolSelectRoots() {
  if (!measuresEl) return;
  for (const host of measuresEl.querySelectorAll(".add-symbol-mount")) {
    const idx = Number(host.getAttribute("data-measure-index"));
    if (Number.isNaN(idx)) continue;
    const root = createRoot(host);
    addSymbolRoots.set(idx, root);
    root.render(
      createElement(
        I18nProvider,
        null,
        createElement(AddSymbolSelect, {
          measureIndex: idx,
          nativeSelectId: `addSymbol-m${idx}`,
          onPick: (symbolId) => {
            if (!measures[idx].symbols.includes(symbolId)) {
              const beatCount = getBeatCount(styleSelEl.value, timeSigEl.value);
              applyRepeatSymbolRules(measures[idx], symbolId, beatCount);
              measures[idx].symbols.push(symbolId);
            }
            renderMeasures();
          },
        }),
      ),
    );
  }
}

/** How many chord “beats” per measure for a time signature (style-specific). */
function quarterPulse(num, den) {
  if (den === 4 || den === 2) return num;
  if (den === 8) return num;
  return Math.max(1, num);
}

function swingTwoFeel(num, den) {
  if (den === 4 || den === 2) return Math.max(1, Math.ceil(num / 2));
  if (den === 8) return Math.max(1, Math.ceil(num / 2));
  return quarterPulse(num, den);
}

function compoundDuple(num, den) {
  if (den === 8 && num % 3 === 0) return num / 3;
  return quarterPulse(num, den);
}

function halfNotePulse(num, den) {
  if (den === 4 || den === 2) return Math.max(1, Math.ceil(num / 2));
  if (den === 8) return Math.max(1, Math.ceil(num / 2));
  return quarterPulse(num, den);
}

const BEAT_MODE_FN = {
  quarterPulse,
  swingTwoFeel,
  compoundDuple,
  halfNotePulse,
};

/**
 * Drum style → chord grid mode. Unlisted styles use quarterPulse (Gypsy-style quarter comping).
 */
/** Empty beat slots: Gypsy/swing carry the chord symbol (re-strum each beat). Ballad Swing = no symbol on blanks (no new strike). If chord or bass length > 100%, sustain is not cut on beats with no strike while a segment is active (all styles). */
const STYLE_KEYS_NO_CHORD_CARRY_ON_EMPTY_BEAT = new Set(["jazz-ballad-swing"]);

const STYLE_BEAT_MODE = new Map([
  ["jazz-gypsy-jazz", "quarterPulse"],
  ["jazz-guitar-trio", "swingTwoFeel"],
  ["jazz-slow-swing", "swingTwoFeel"],
  ["jazz-medium-swing", "swingTwoFeel"],
  ["jazz-medium-up-swing", "swingTwoFeel"],
  ["jazz-medium-up-swing-2", "swingTwoFeel"],
  ["jazz-up-tempo-swing", "swingTwoFeel"],
  ["jazz-up-tempo-swing-2", "swingTwoFeel"],
  ["jazz-swing-two-four", "swingTwoFeel"],
  ["jazz-new-orleans-swing", "swingTwoFeel"],
  ["jazz-trad-jazz", "swingTwoFeel"],
  ["jazz-second-line", "quarterPulse"],
  ["jazz-ballad-double-time-feel", "quarterPulse"],
  ["jazz-ballad-even", "quarterPulse"],
  ["jazz-ballad-swing", "quarterPulse"],
  ["jazz-blue-note", "quarterPulse"],
  ["jazz-bossa-nova", "quarterPulse"],
  ["jazz-bossa-swing", "quarterPulse"],
  ["jazz-doo-doo-cats", "quarterPulse"],
  ["jazz-even-16ths", "quarterPulse"],
  ["jazz-even-8ths", "quarterPulse"],
  ["jazz-even-8ths-open", "quarterPulse"],
  ["jazz-latin", "quarterPulse"],
  ["jazz-afro-12-8", "compoundDuple"],
]);

function parseTimeSig(ts) {
  const p = String(ts).split("/").map(Number);
  return { num: p[0], den: p[1] };
}

function getBeatMode(styleKey) {
  return STYLE_BEAT_MODE.get(styleKey) || "quarterPulse";
}

function getBeatCount(styleKey, timeSig) {
  const mode = getBeatMode(styleKey);
  const fn = BEAT_MODE_FN[mode] || quarterPulse;
  const { num, den } = parseTimeSig(timeSig);
  if (!num || !den) return 4;
  const n = Math.round(fn(num, den));
  return Math.min(32, Math.max(1, n));
}

function padSlots(slots, beatCount) {
  const a = Array.isArray(slots) ? slots.slice(0, beatCount) : [];
  while (a.length < beatCount) a.push("");
  return a;
}

function normalizeMeasureSlots(measure, beatCount) {
  if (!Array.isArray(measure.slots)) {
    const c = typeof measure.chord === "string" ? measure.chord : "";
    measure.slots = Array(beatCount).fill("");
    if (c.trim()) measure.slots[0] = c;
    delete measure.chord;
  } else {
    measure.slots = padSlots(measure.slots, beatCount);
  }
}

function normalizeAllMeasuresSlots(styleKey, timeSig) {
  const bc = getBeatCount(styleKey, timeSig);
  for (const m of measures) {
    normalizeMeasureSlots(m, bc);
  }
}

function measureHidesChord(symbols) {
  return symbols.includes("repeatOneBar") || symbols.includes("repeatTwoBars");
}

function applyRepeatSymbolRules(measure, newId, beatCount) {
  const empty = () => Array(beatCount).fill("");
  if (newId === "repeatOneBar") {
    measure.symbols = measure.symbols.filter((x) => x !== "repeatTwoBars");
    measure.slots = empty();
    delete measure.chord;
  } else if (newId === "repeatTwoBars") {
    measure.symbols = measure.symbols.filter((x) => x !== "repeatOneBar");
    measure.slots = empty();
    delete measure.chord;
  }
}

/**
 * Effective chord slots for playback (and rest detection).
 * Repeat measures store empty slots; must follow the chain to the source bar.
 */
function getSlotsForMeasure(measures, barIndex, beatCount) {
  if (barIndex < 0) return Array(beatCount).fill("");
  const m = measures[barIndex];
  if (!m) return Array(beatCount).fill("");
  if (m.symbols.includes("repeatOneBar") && barIndex > 0) {
    return getSlotsForMeasure(measures, barIndex - 1, beatCount);
  }
  if (m.symbols.includes("repeatTwoBars") && barIndex > 1) {
    return getSlotsForMeasure(measures, barIndex - 2, beatCount);
  }
  return padSlots(m.slots, beatCount);
}

/** Every beat slot blank → whole measure is a rest (drums only; carry is not applied this bar). */
function measureSlotsAreAllEmpty(slots) {
  return (slots || []).every((x) => !String(x ?? "").trim());
}

function findFirstSymbolIndex(measures, symId) {
  return measures.findIndex((m) => m.symbols.includes(symId));
}

/**
 * Skip alternate endings inside a repeat (| … :|). Outside repeats, endings are ignored.
 */
function shouldSkipEndingForRepeat(symbols, sectionPass, inRepeat) {
  if (!inRepeat) return false;
  if (symbols.includes("ending1") && sectionPass === 2) return true;
  if (symbols.includes("ending2") && sectionPass === 1) return true;
  if (symbols.includes("ending3") && sectionPass === 1) return true;
  if (symbols.includes("endingOpen") && sectionPass === 1) return true;
  return false;
}

/**
 * Expands |: … :| repeats, endings, to coda, D.C./D.S. al Fine/Coda, and Fine.
 * A right repeat alone (no left repeat on that measure) repeats from the first measure.
 * @returns {{ indices: number[], truncated: boolean, navWarning: string }}
 */
function expandPlayOrder(measures) {
  const n = measures.length;
  const order = [];
  let i = 0;
  const stack = [];
  let skipLeftPush = false;
  const codaIdx = findFirstSymbolIndex(measures, "rehearseCoda");
  const segnoIdx = findFirstSymbolIndex(measures, "rehearseSegno");
  /** @type {null | 'untilFine' | 'untilCoda'} */
  let navMode = null;
  let navWarning = "";
  let guard = 0;
  const maxGuard = Math.max(64, n * 64);
  let truncated = false;

  function warnNav(msg) {
    if (!navWarning.includes(msg))
      navWarning = navWarning ? `${navWarning}\n${msg}` : msg;
  }

  while (i < n && guard++ < maxGuard) {
    const sym = measures[i].symbols;
    const inRepeat = stack.length > 0;
    const sectionPass = inRepeat && stack[stack.length - 1].returning ? 2 : 1;

    if (shouldSkipEndingForRepeat(sym, sectionPass, inRepeat)) {
      i++;
      skipLeftPush = false;
      continue;
    }

    order.push(i);

    if (sym.includes("rightRepeat")) {
      if (stack.length === 0 && !sym.includes("leftRepeat")) {
        stack.push({ leftBar: 0, returning: false });
      }
      if (stack.length > 0) {
        const top = stack[stack.length - 1];
        if (!top.returning) {
          if (top.leftBar === i && sym.includes("leftRepeat")) {
            stack.pop();
            i++;
            skipLeftPush = false;
            continue;
          }
          top.returning = true;
          i = top.leftBar;
          skipLeftPush = true;
          continue;
        }
        stack.pop();
      }
    }

    if (sym.includes("leftRepeat") && !skipLeftPush) {
      stack.push({ leftBar: i, returning: false });
    }
    skipLeftPush = false;

    const toCodaHere =
      sym.includes("endingOpen") &&
      codaIdx >= 0 &&
      codaIdx > i &&
      ((inRepeat && sectionPass === 2) || navMode === "untilCoda");
    if (toCodaHere) {
      stack.length = 0;
      navMode = null;
      i = codaIdx;
      skipLeftPush = false;
      continue;
    }

    if (sym.includes("dcAlFine")) {
      stack.length = 0;
      navMode = "untilFine";
      i = 0;
      skipLeftPush = false;
      continue;
    }
    if (sym.includes("dsAlFine")) {
      stack.length = 0;
      navMode = "untilFine";
      if (segnoIdx < 0) {
        warnNav("D.S. al Fine: no Segno mark; replaying from start.");
        i = 0;
      } else {
        i = segnoIdx;
      }
      skipLeftPush = false;
      continue;
    }
    if (sym.includes("dcAlCoda")) {
      stack.length = 0;
      navMode = "untilCoda";
      i = 0;
      skipLeftPush = false;
      continue;
    }
    if (sym.includes("dsAlCoda")) {
      stack.length = 0;
      navMode = "untilCoda";
      if (segnoIdx < 0) {
        warnNav("D.S. al Coda: no Segno mark; replaying from start.");
        i = 0;
      } else {
        i = segnoIdx;
      }
      skipLeftPush = false;
      continue;
    }

    if (navMode === "untilFine" && sym.includes("fine")) {
      navMode = null;
      break;
    }

    i++;
  }

  if (guard >= maxGuard) truncated = true;
  if (navMode === "untilFine" && !truncated) {
    warnNav("D.C./D.S. al Fine: reached end of chart without a Fine mark.");
  }
  if (navMode === "untilCoda" && !truncated) {
    warnNav(
      "D.C./D.S. al Coda: reached end of chart without a To Coda (open ending) jump.",
    );
  }
  return { indices: order, truncated, navWarning };
}

/**
 * Chord for one beat: either the symbol in that slot, or (when carryAcrossEmptySlots) the last non-empty
 * slot in 0..beatIdx / carryIn from the prior bar.
 */
function chordForBeatInBar(
  slots,
  beatIdx,
  carryIn,
  carryAcrossEmptySlots = true,
) {
  const slot = slots[beatIdx] != null ? String(slots[beatIdx]).trim() : "";
  if (!carryAcrossEmptySlots) {
    return slot || null;
  }
  let last = carryIn;
  for (let s = 0; s <= beatIdx; s++) {
    const t = slots[s] != null ? String(slots[s]).trim() : "";
    if (t) last = t;
  }
  return last?.trim() ? last.trim() : null;
}

const SUFFIX_TO_TONAL = new Map([
  ["", ""],
  ["^7", "maj7"],
  ["-7", "m7"],
  ["o7", "dim7"],
  ["7", "7"],
  ["-", "m"],
  ["o", "dim"],
  ["+", "aug"],
  ["6", "6"],
  ["69", "69"],
  ["9", "9"],
  ["7alt", "7alt"],
  ["7b9", "7b9"],
  ["7#9", "7#9"],
  ["7sus", "7sus4"],
  ["^7#11", "maj7#11"],
  ["^7b5", "maj7b5"],
  ["^7#5", "maj7#5"],
  ["^7#9", "maj7#9"],
  ["^9", "maj9"],
  ["^9#11", "maj9#11"],
  ["^13", "maj13"],
  ["^13#11", "maj13#11"],
  ["-9", "m9"],
  ["-6", "m6"],
  ["-^7", "mmaj7"],
  ["-^9", "mmaj9"],
  ["-^11", "mmaj11"],
  ["-^13", "mmaj13"],
  ["sus2", "sus2"],
  ["sus4", "sus4"],
  ["add2", "add2"],
  ["add4", "add4"],
  ["5", "5"],
  ["-add2", "madd2"],
  ["-add4", "madd4"],
  ["7susb9", "7sus4b9"],
  ["7susb9b1", "7sus4b9"],
  ["7susadd3", "7sus4add3"],
  ["9sus", "9sus4"],
  ["13sus", "13sus4"],
  ["7#11", "7#11"],
  ["7b5", "7b5"],
  ["7#5", "7#5"],
  ["7b13", "7b13"],
  ["7#9#11", "7#9#11"],
  ["7#9b5", "7#9b5"],
  ["7add13", "7add13"],
  ["9#11", "9#11"],
  ["9b5", "9b5"],
  ["9#5", "9#5"],
  ["13", "13"],
  ["13#11", "13#11"],
  ["13#9", "13#9"],
  ["13b9", "13b9"],
]);

const SPECIAL_SUFFIX_SEMITONES = new Map([
  ["o^7", [0, 3, 6, 11]],
  ["^7b5", [0, 4, 6, 11]],
  ["^7#9", [0, 4, 7, 11, 15]],
  ["-^11", [0, 3, 5, 7, 11]],
  ["-^13", [0, 3, 7, 9, 11]],
  ["add4", [0, 4, 5, 7]],
  ["-add2", [0, 2, 3, 7]],
  ["7susb9", [0, 1, 5, 7, 10]],
  ["7susb9b1", [0, 1, 5, 7, 10]],
  ["7susadd3", [0, 4, 5, 7, 10]],
]);

function styleKeyToLabel(sk) {
  const tri = sk.match(/^jazz-(.+)-(\d{1,2})-(\d{1,2})$/);
  if (tri) {
    const words = tri[1]
      .split("-")
      .map((w) => w[0].toUpperCase() + w.slice(1))
      .join(" ");
    return `Jazz – ${words} (${tri[2]}/${tri[3]})`;
  }
  const rest = sk
    .replace(/^jazz-/, "")
    .split("-")
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(" ");
  return `Jazz – ${rest}`;
}

/**
 * iReal and some fake books put an alternate reading in parentheses after the playable symbol,
 * e.g. A-6(C^7), Bb7(Bb-7b5), D-6(D-7). Playback uses only the primary symbol before "(".
 */
function primaryChordSymbolForPlayback(input) {
  let s = String(input ?? "")
    .trim()
    .replace(/\s+/g, "");
  const open = s.indexOf("(");
  if (open > 0) {
    s = s.slice(0, open);
  }
  return s.trim();
}

function splitRoot(str) {
  const m = str
    .trim()
    .replace(/\s+/g, "")
    .match(/^([A-Ga-g])([#b♯♭]?)(.*)$/);
  if (!m) return null;
  const acc =
    m[2] === "♯" || m[2] === "𝄪"
      ? "#"
      : m[2] === "♭" || m[2] === "𝄫"
        ? "b"
        : m[2] || "";
  const root = m[1].toUpperCase() + acc;
  const suffix = m[3];
  return { root, suffix };
}

function tryChordGet(name) {
  const c = Chord.get(name);
  if (c && !c.empty && Array.isArray(c.notes) && c.notes.length > 0) {
    return c.notes;
  }
  return null;
}

function tryGetChordType(typeName, tonic) {
  if (typeof Chord.getChord !== "function") return null;
  const c = Chord.getChord(typeName, tonic);
  if (c && !c.empty && Array.isArray(c.notes) && c.notes.length > 0) {
    return c.notes;
  }
  return null;
}

function jazzToTonalName(root, suffix) {
  if (SPECIAL_SUFFIX_SEMITONES.has(suffix)) return null;
  const candidates = [];
  const mapped = SUFFIX_TO_TONAL.get(suffix);
  if (mapped !== undefined) {
    candidates.push(mapped === "" ? root : root + mapped);
    if (/^-\^\d+$/.test(suffix)) {
      const n = suffix.slice(2);
      candidates.push(`${root}mMaj${n}`);
    }
  }
  let s = suffix.replace(/♯/g, "#").replace(/♭/g, "b");
  s = s.replace(/^-\^(\d+)/, (_, n) => `mmaj${n}`);
  s = s.replace(/\^(\d+)/g, (_, n) => `maj${n}`);
  if (s.startsWith("-")) s = `m${s.slice(1)}`;
  s = s.replace(/^o7/, "dim7");
  if (s === "o") s = "dim";
  if (s === "+") s = "aug";
  candidates.push(s === "" ? root : root + s);
  for (const name of [...new Set(candidates)]) {
    const notes = tryChordGet(name);
    if (notes) return notes;
  }
  if (/^-\^\d+$/.test(suffix)) {
    const n = suffix.slice(2);
    for (const t of [`mMaj${n}`, `mmaj${n}`]) {
      const notes = tryGetChordType(t, root);
      if (notes) return notes;
    }
  }
  return null;
}

function notesToMidiVoicing(noteNames) {
  let last = 47;
  const out = [];
  for (const name of noteNames) {
    let placed = null;
    for (let o = 3; o <= 6; o++) {
      const m = Midi.toMidi(`${name}${o}`);
      if (m !== null && m > last) {
        placed = m;
        break;
      }
    }
    if (placed === null) {
      for (let o = 2; o <= 7; o++) {
        const m = Midi.toMidi(`${name}${o}`);
        if (m !== null && m > last) {
          placed = m;
          break;
        }
      }
    }
    if (placed === null) throw new Error(`Could not place note ${name}`);
    out.push(placed);
    last = placed;
  }
  return out;
}

function invertClosedVoicing(sortedAsc, inversionIndex) {
  const n = sortedAsc.length;
  if (n === 0) return [];
  const k = ((inversionIndex % n) + n) % n;
  const upper = sortedAsc.slice(k);
  const lowerRaised = sortedAsc.slice(0, k).map((m) => m + 12);
  return upper.concat(lowerRaised);
}

const VOICING_MIDI_MIN = 48;
const VOICING_MIDI_MAX = 83;

/** Random inversion only; octave is chosen deterministically to sit near the middle of the range. */
function randomInversionVoicing(midiNotes) {
  const sorted = [...midiNotes].sort((a, b) => a - b);
  const n = sorted.length;
  const inv = Math.floor(Math.random() * n);
  const base = invertClosedVoicing(sorted, inv);
  const minB = Math.min(...base);
  const maxB = Math.max(...base);
  const kMin = Math.ceil((VOICING_MIDI_MIN - minB) / 12);
  const kMax = Math.floor((VOICING_MIDI_MAX - maxB) / 12);
  const idealOctaves = Math.round(
    ((VOICING_MIDI_MIN + VOICING_MIDI_MAX) / 2 - (minB + maxB) / 2) / 12,
  );
  const octShift =
    kMin <= kMax ? Math.min(Math.max(idealOctaves, kMin), kMax) : idealOctaves;
  let out = base.map((m) => m + 12 * octShift);
  out = out.map((m) => {
    let x = m;
    while (x < VOICING_MIDI_MIN) x += 12;
    while (x > VOICING_MIDI_MAX) x -= 12;
    return x;
  });
  return { midis: out };
}

function specialSemitonesToMidi(root, semis) {
  const base = Midi.toMidi(`${root}3`);
  if (base === null) throw new Error(`Bad root ${root}`);
  return semis.map((s) => base + s);
}

function chordSymbolToMidi(input) {
  const raw = primaryChordSymbolForPlayback(input);
  if (!raw) throw new Error("Empty chord.");
  let notes = tryChordGet(raw);
  if (notes) return notesToMidiVoicing(notes);
  const parts = splitRoot(raw);
  if (!parts) {
    throw new Error("Could not parse root (use A–G with optional #/b).");
  }
  const { root, suffix } = parts;
  if (SPECIAL_SUFFIX_SEMITONES.has(suffix)) {
    return specialSemitonesToMidi(root, SPECIAL_SUFFIX_SEMITONES.get(suffix));
  }
  notes = jazzToTonalName(root, suffix);
  if (notes?.length) return notesToMidiVoicing(notes);
  throw new Error(`Unknown chord: ${input}`);
}

/** Tonal intervals that imply a 9th, 11th, or 13th (no extra add9 then). */
function chordSymbolHasNinthOrHigher(symbol) {
  const raw = primaryChordSymbolForPlayback(symbol);
  const c = Chord.get(raw.replace(/\s+/g, ""));
  if (c && !c.empty && Array.isArray(c.intervals)) {
    return c.intervals.some((iv) => /^(9|11|12|13)/.test(iv));
  }
  const p = splitRoot(raw);
  const suf = p?.suffix ?? "";
  return /(^|[^0-9])9|69|11|13|add9|#9|b9|-9|\^9|maj9|mmaj9/i.test(suf);
}

function chordSymbolHasSixthOrThirteenth(symbol) {
  const raw = primaryChordSymbolForPlayback(symbol);
  const c = Chord.get(raw.replace(/\s+/g, ""));
  if (c && !c.empty && Array.isArray(c.intervals)) {
    return c.intervals.some((iv) => /^(6|13)/.test(iv));
  }
  const p = splitRoot(raw);
  const suf = p?.suffix ?? "";
  return /(^|[^0-9])6|69|13/i.test(suf);
}

/**
 * Replace major or minor third (relative to root) with 2 or 4 above root (sus2 / sus4).
 * Returns a new array; if no third was found, returns a copy of midis unchanged.
 */
function replaceThirdWithSuspension(midis, rootName, useSus2) {
  const r0 = Midi.toMidi(`${rootName}0`);
  if (r0 == null) return midis.slice();
  const rpc = ((r0 % 12) + 12) % 12;
  const targetPc = useSus2 ? (rpc + 2) % 12 : (rpc + 5) % 12;
  let changed = false;
  const out = midis.map((m) => {
    const pc = ((m % 12) + 12) % 12;
    const iv = (pc - rpc + 12) % 12;
    if (iv !== 3 && iv !== 4) return m;
    changed = true;
    let delta = (targetPc - pc + 12) % 12;
    if (delta > 6) delta -= 12;
    return m + delta;
  });
  return changed ? out : midis.slice();
}

function clampMidiToVoicingRange(m) {
  let x = m;
  while (x < VOICING_MIDI_MIN) x += 12;
  while (x > VOICING_MIDI_MAX) x -= 12;
  return x;
}

/**
 * Add 9th (high) and/or major 6th when the symbol does not already include them.
 */
function applyAddedTonesToMidis(symbol, midis) {
  const raw = primaryChordSymbolForPlayback(symbol);
  const parts = splitRoot(raw);
  if (!parts) return midis.slice();
  const r0 = Midi.toMidi(`${parts.root}0`);
  if (r0 == null) return midis.slice();
  const rpc = ((r0 % 12) + 12) % 12;
  const out = midis.slice();
  const pcs = new Set(out.map((m) => ((m % 12) + 12) % 12));

  if (!chordSymbolHasNinthOrHigher(symbol)) {
    const ninthPc = (rpc + 2) % 12;
    if (!pcs.has(ninthPc)) {
      const hi = Math.max(...out);
      let step = (ninthPc - (hi % 12) + 12) % 12;
      if (step === 0) step = 12;
      let n = hi + step;
      n = clampMidiToVoicingRange(n);
      if (out.includes(n)) n = clampMidiToVoicingRange(n + 12);
      out.push(n);
      pcs.add(ninthPc);
    }
  }

  if (!chordSymbolHasSixthOrThirteenth(symbol)) {
    const sixPc = (rpc + 9) % 12;
    if (!pcs.has(sixPc)) {
      const hi = Math.max(...out);
      let step = (sixPc - (hi % 12) + 12) % 12;
      if (step === 0) step = 12;
      let n = hi + step;
      n = clampMidiToVoicingRange(n);
      if (out.includes(n)) n = clampMidiToVoicingRange(n + 12);
      out.push(n);
    }
  }

  return out.sort((a, b) => a - b);
}

/** @param {{ kind: "single", midis: number[] }} plan */
function cloneChordPlayPlan(plan) {
  return { kind: "single", midis: plan.midis.slice() };
}

function findBassFallbackPreset(synth) {
  const list = synth.soundBankManager.presetList;
  return list.find((p) => /bass/i.test(p.name) && /electric/i.test(p.name));
}

function applyPatchesToSynthInstance(synthInstance, guitarSub, bassSub) {
  const g = (guitarSub || DEFAULT_CHORD_PRESET).trim();
  const b = (bassSub || DEFAULT_BASS_PRESET).trim();
  const guitarPreset =
    findPresetForInstrumentOption(synthInstance, g, CHORD_INSTRUMENT_OPTIONS) ||
    findPresetBySubstr(synthInstance, g);
  if (!guitarPreset) {
    throw new Error(`Chord instrument preset "${g}" not found in SoundFont.`);
  }
  const { name: _gn, isAnyDrums: _gd, ...gPatch } = guitarPreset;
  synthInstance.midiChannels[0].stopAllNotes(true);
  synthInstance.midiChannels[0].setPatch(gPatch);

  const bassPreset =
    findPresetForInstrumentOption(synthInstance, b, BASS_INSTRUMENT_OPTIONS) ||
    findPresetBySubstr(synthInstance, b) ||
    findBassFallbackPreset(synthInstance);
  if (!bassPreset) {
    throw new Error(`Bass instrument preset "${b}" not found in SoundFont.`);
  }
  const { name: _bn, isAnyDrums: _bd, ...bassPatch } = bassPreset;
  synthInstance.midiChannels[BASS_LINE_CHANNEL].stopAllNotes(true);
  synthInstance.midiChannels[BASS_LINE_CHANNEL].setPatch(bassPatch);
  forceBassChannelMelodic(synthInstance);
}

/**
 * Some SoundFonts mark melodic bass presets as percussion; drum mode ignores normal MIDI keys → silence.
 */
function forceBassChannelMelodic(synth) {
  const ch = synth.midiChannels[BASS_LINE_CHANNEL];
  if (ch?.drumChannel) {
    ch.setDrumFlag(false);
  }
}

/** Route notes through the channel object so voice allocation matches `getVoices(this.channel, …)`. */
function backingNoteOn(synth, channelIndex, midiNote, velocity) {
  synth.midiChannels[channelIndex].noteOn(midiNote, velocity);
}

function backingStopAllOnChannel(synth, channelIndex) {
  synth.midiChannels[channelIndex].stopAllNotes(false);
}

/**
 * First three chord tones (Tonal order when available), voiced into bass range.
 * @returns {number[] | null} Three ascending MIDI note numbers.
 */
function chordSymbolToBassTriadMidis(symbol) {
  const raw = primaryChordSymbolForPlayback(symbol);
  if (!raw) return null;
  const compact = raw.replace(/\s+/g, "");
  let noteNames = tryChordGet(compact);
  if (!noteNames) {
    const parts = splitRoot(raw);
    if (!parts) return null;
    const { root, suffix } = parts;
    if (SPECIAL_SUFFIX_SEMITONES.has(suffix)) {
      const semis = SPECIAL_SUFFIX_SEMITONES.get(suffix);
      return clampThreeMidiToBassRange(
        specialSemitonesToMidi(root, semis.slice(0, 3)),
      );
    }
    noteNames = jazzToTonalName(root, suffix);
  }
  if (!noteNames || noteNames.length === 0) return null;
  const midis = [];
  for (const n of noteNames.slice(0, 3)) {
    const m = Midi.toMidi(`${n}2`);
    if (m != null) midis.push(m);
  }
  if (midis.length < 3) {
    try {
      const fb = chordSymbolToMidi(symbol);
      const uniq = [];
      const seen = new Set();
      for (const m of [...fb].sort((a, b) => a - b)) {
        const pc = ((m % 12) + 12) % 12;
        if (seen.has(pc)) continue;
        seen.add(pc);
        uniq.push(m);
        if (uniq.length >= 3) break;
      }
      while (uniq.length < 3) uniq.push(uniq[0] ?? 48);
      return clampThreeMidiToBassRange(uniq);
    } catch {
      return null;
    }
  }
  return clampThreeMidiToBassRange(midis);
}

/** @param {number[]} three */
function clampThreeMidiToBassRange(three) {
  if (three.length < 3) return null;
  let a = three[0];
  let b = three[1];
  let c = three[2];
  const sorted = [a, b, c].sort((x, y) => x - y);
  a = sorted[0];
  b = sorted[1];
  c = sorted[2];
  for (let i = 0; i < 12; i++) {
    if (c <= BASS_MIDI_HI && a >= BASS_MIDI_LO) return [a, b, c];
    if (c > BASS_MIDI_HI) {
      a -= 12;
      b -= 12;
      c -= 12;
    } else {
      a += 12;
      b += 12;
      c += 12;
    }
  }
  return [a, b, c];
}

/** @type {any} */
let drumManifest = null;
const drumBufferCache = new Map();

async function loadDrumManifest() {
  const url = new URL(DRUM_MANIFEST, window.location.href).href;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Drum manifest ${res.status}`);
  drumManifest = await res.json();
}

/**
 * If a style has no e.g. "first-1" files (common), try other bar kinds from the same style.
 * Still never mixes another style.
 */
const DRUM_ROLE_TRIES = {
  first: ["first", "middle", "fill", "oneshot"],
  middle: ["middle", "first", "fill", "oneshot"],
  fill: ["fill", "middle", "first", "oneshot"],
  stop: ["stop", "middle", "fill", "oneshot"],
  oneshot: ["oneshot", "middle", "fill", "first"],
};

/**
 * Drum clips for the selected style only (manifest styleKey + filename prefix).
 */
function pickDrumCandidates(styleKey, timeSig, role, targetBpm) {
  if (!drumManifest?.entries) return { list: [], fallbackNote: "" };
  const inStyle = (e) => {
    if (e.styleKey !== styleKey) return false;
    const base = e.file.replace(/^.*\//, "").replace(/\.m4a$/i, "");
    return base === styleKey || base.startsWith(`${styleKey}-`);
  };

  const filterFor = (ts, rolePrefix) =>
    drumManifest.entries.filter(
      (e) => inStyle(e) && e.timeSig === ts && e.barKind.startsWith(rolePrefix),
    );

  const tryMeter = (ts) => {
    const tries = DRUM_ROLE_TRIES[role] || [role];
    for (const r of tries) {
      const found = filterFor(ts, r);
      if (found.length) {
        return {
          list: found,
          usedRole: r,
          roleNote:
            r !== role
              ? `This style has no "${role}" loops; using "${r}" from the same style.`
              : "",
        };
      }
    }
    return { list: [], usedRole: null, roleNote: "" };
  };

  let { list, roleNote } = tryMeter(timeSig);
  let note = roleNote;

  if (!list.length && timeSig !== "4/4") {
    const alt = tryMeter("4/4");
    list = alt.list;
    if (list.length) {
      const parts = [
        `No ${timeSig} drums for this style; using 4/4 clips from the same style only.`,
      ];
      if (alt.roleNote) parts.push(alt.roleNote);
      note = parts.join(" ");
    }
  }

  if (!list.length) {
    note =
      note ||
      `No "${styleKey}" drum clips for this bar (${role}). Drums muted for those bars.`;
  }

  list.sort(
    (a, b) => Math.abs(a.bpm - targetBpm) - Math.abs(b.bpm - targetBpm),
  );
  return { list, fallbackNote: note };
}

function pickOneDrumEntry(candidates, variantHint) {
  if (!candidates.length) return null;
  const oneBar = candidates.filter((e) => e.bars === 1);
  const narrowed = oneBar.length ? oneBar : candidates;
  const byVar = narrowed.filter((e) =>
    variantHint ? e.variantLetter === variantHint : !e.variantLetter,
  );
  const pool = byVar.length ? byVar : narrowed;
  return pool[Math.floor(Math.random() * pool.length)];
}

async function getDrumBuffer(ctx, relPath) {
  if (drumBufferCache.has(relPath)) return drumBufferCache.get(relPath);
  const url = new URL(relPath, window.location.href).href;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Drum fetch ${relPath}`);
  const arr = await res.arrayBuffer();
  const buf = await ctx.decodeAudioData(arr.slice(0));
  drumBufferCache.set(relPath, buf);
  return buf;
}

let audioCtx = null;
let drumGain = null;
/** Live graph: SpessaSynth on main thread when AudioWorklet is unavailable. */
let synth = null;
let synthWorkletNode = null;
let gainNode = null;
let sf2Buffer = null;

function resolveAssetUrl(spec) {
  const normalized = spec.replace(/\\/g, "/");
  const path = normalized
    .split("/")
    .map((seg) => encodeURIComponent(seg))
    .join("/");
  return new URL(path, window.location.href).href;
}

async function ensureSf2Loaded() {
  if (sf2Buffer) return sf2Buffer;
  const url = resolveAssetUrl(SF2_FILE);
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(
      `Could not load "${SF2_FILE}" (${res.status}). Use a local HTTP server, not file://.`,
    );
  }
  sf2Buffer = await res.arrayBuffer();
  return sf2Buffer;
}

async function prewarmSynthInstance(synthInstance) {
  const q = RENDER_QUANTUM;
  const L = new Float32Array(q);
  const R = new Float32Array(q);
  for (let r = 0; r < 6; r++) {
    for (let i = 0; i < 40; i++) {
      L.fill(0);
      R.fill(0);
      synthInstance.process(L, R, 0, q);
    }
    await new Promise((resolve) => requestAnimationFrame(resolve));
  }
  synthInstance.midiChannels[0].stopAllNotes(true);
  synthInstance.noteOn(0, 60, 1);
  synthInstance.noteOn(0, 64, 1);
  synthInstance.noteOn(0, 67, 1);
  for (let i = 0; i < 64; i++) {
    L.fill(0);
    R.fill(0);
    synthInstance.process(L, R, 0, q);
  }
  synthInstance.midiChannels[0].stopAllNotes(true);
  await new Promise((resolve) => requestAnimationFrame(resolve));
}

function prewarmSynthOfflineQuick(synthInstance) {
  const q = RENDER_QUANTUM;
  const L = new Float32Array(q);
  const R = new Float32Array(q);
  for (let i = 0; i < 120; i++) {
    L.fill(0);
    R.fill(0);
    synthInstance.process(L, R, 0, q);
  }
  synthInstance.midiChannels[0].stopAllNotes(true);
  if (synthInstance.midiChannels[BASS_LINE_CHANNEL]) {
    synthInstance.midiChannels[BASS_LINE_CHANNEL].stopAllNotes(true);
  }
}

function spessaSynthWorkletModuleUrl() {
  if (typeof window === "undefined") {
    return `/${SPESSA_WORKLET_BUNDLE}`;
  }
  return new URL(`/${SPESSA_WORKLET_BUNDLE}`, window.location.origin).href;
}

async function createLiveSynthAudioWorkletNode(ctx) {
  await ctx.audioWorklet.addModule(spessaSynthWorkletModuleUrl(), {
    type: "module",
  });
  const node = new AudioWorkletNode(ctx, "spessa-synth", {
    numberOfInputs: 0,
    numberOfOutputs: 1,
    channelCount: 2,
    channelCountMode: "explicit",
    outputChannelCount: [2],
    processorOptions: { sampleRate: ctx.sampleRate },
  });
  const copy = sf2Buffer.slice(0);
  await new Promise((resolve, reject) => {
    const timeoutMs = 120000;
    const t = setTimeout(
      () => reject(new Error("Synthesizer worklet init timed out")),
      timeoutMs,
    );
    node.port.onmessage = (e) => {
      const d = e.data;
      if (d?.type === "patchError") {
        setStatus(
          String(d.message || t("status.instrumentChangeFailed")),
          true,
        );
        return;
      }
      if (d?.type === "ready") {
        clearTimeout(t);
        resolve();
      } else if (d?.type === "error") {
        clearTimeout(t);
        reject(new Error(d.message || "Worklet init failed"));
      }
    };
    node.port.postMessage(
      {
        type: "init",
        sf2Buffer: copy,
        guitarPresetSubstr: getChordInstrumentSubstr(),
        bassPresetSubstr: getBassInstrumentSubstr(),
        sampleRate: ctx.sampleRate,
      },
      [copy],
    );
  });
  return node;
}

async function ensureAudioGraph() {
  if ((synthWorkletNode || synth) && audioCtx) return;

  await ensureSf2Loaded();

  audioCtx = new AudioContext();
  drumGain = audioCtx.createGain();
  drumGain.gain.value = 0;
  drumGain.connect(audioCtx.destination);

  gainNode = audioCtx.createGain();
  gainNode.gain.value = 0;
  gainNode.connect(audioCtx.destination);

  let usedWorklet = false;
  try {
    synthWorkletNode = await createLiveSynthAudioWorkletNode(audioCtx);
    synthWorkletNode.connect(gainNode);
    usedWorklet = true;
  } catch (_) {
    synthWorkletNode = null;
  }

  if (!usedWorklet) {
    const sr = audioCtx.sampleRate;
    synth = new SpessaSynthProcessor(sr, {
      enableEventSystem: false,
      enableEffects: false,
    });

    const bank = SoundBankLoader.fromArrayBuffer(sf2Buffer);
    synth.soundBankManager.addSoundBank(bank, "main");
    await synth.processorInitialized;
    synth.setMasterParameter("autoAllocateVoices", true);

    applyPatchesToSynthInstance(
      synth,
      getChordInstrumentSubstr(),
      getBassInstrumentSubstr(),
    );

    await prewarmSynthInstance(synth);

    const bufSize = 512;
    const left = new Float32Array(bufSize);
    const right = new Float32Array(bufSize);

    const scriptNode = audioCtx.createScriptProcessor(bufSize, 0, 2);
    scriptNode.onaudioprocess = (e) => {
      const outL = e.outputBuffer.getChannelData(0);
      const outR = e.outputBuffer.getChannelData(1);
      left.fill(0);
      right.fill(0);
      for (let off = 0; off < bufSize; off += RENDER_QUANTUM) {
        synth.process(left, right, off, RENDER_QUANTUM);
      }
      outL.set(left);
      outR.set(right);
    };
    scriptNode.connect(gainNode);
  }

  applyMixFromControls();
}

async function createSynthForSampleRate(sr, guitarSub, bassSub) {
  await ensureSf2Loaded();
  const s = new SpessaSynthProcessor(sr, {
    enableEventSystem: false,
    enableEffects: false,
  });
  const bank = SoundBankLoader.fromArrayBuffer(sf2Buffer);
  s.soundBankManager.addSoundBank(bank, "main");
  await s.processorInitialized;
  s.setMasterParameter("autoAllocateVoices", true);
  applyPatchesToSynthInstance(
    s,
    guitarSub ?? getChordInstrumentSubstr(),
    bassSub ?? getBassInstrumentSubstr(),
  );
  return s;
}

/** Snap MIDI scheduling to the same quantum as SpessaSynth process() for stable offline render. */
function snapBackingMidiSample(sample) {
  return Math.floor(sample / RENDER_QUANTUM) * RENDER_QUANTUM;
}

/**
 * @param {{ sample: number, channel: number, pri: number, kind: 'replace'|'stop', midis?: number[], vel?: number }[]} list
 */
function pushMidiStopForBacking(list, tSec, sampleRate, channel = 0) {
  const s = snapBackingMidiSample(Math.round(tSec * sampleRate));
  list.push({ sample: s, channel, pri: 0, kind: "stop" });
}

/**
 * @param {{ sample: number, channel: number, pri: number, kind: 'replace'|'stop', midis?: number[], vel?: number }[]} list
 */
function pushMidiReplaceForBacking(
  list,
  tSec,
  sampleRate,
  midis,
  vel,
  channel = 0,
) {
  const s = snapBackingMidiSample(Math.round(tSec * sampleRate));
  list.push({ sample: s, channel, pri: 1, kind: "replace", midis, vel });
}

/**
 * Builds a sample-accurate backing timeline (drums + MIDI). Random choices are fixed for this render.
 * @returns {Promise<null | {
 *   sampleRate: number,
 *   durationSec: number,
 *   tailSec: number,
 *   warnOnce: string,
 *   drums: { buffer: AudioBuffer, rate: number, tStart: number, tEnd: number }[],
 *   midiList: { sample: number, channel: number, pri: number, kind: 'replace'|'stop', midis?: number[], vel?: number }[],
 *   barHighlights: { tSec: number, measureIndex: number }[],
 *   totalBars: number
 * }>}
 */
async function buildBackingTrackPlan({
  measures: meas,
  styleKey,
  timeSig,
  tempo,
  repeats,
  embellishOn,
  decodeCtx,
  sustainPct,
  bassVolumePct = 0,
  bassSustainPct = 0.45,
  /** When false, plan building is not aborted if `playing` becomes false (e.g. MP3 export). */
  requirePlayingCheck = true,
}) {
  const sr = decodeCtx.sampleRate;
  const tailSec = 0.4;
  let tNext = 0;
  let globalBar = 0;
  let warnOnce = "";
  let carryChord = null;
  /** @type {{ buffer: AudioBuffer, rate: number, tStart: number, tEnd: number }[]} */
  const drums = [];
  /** @type {{ sample: number, channel: number, pri: number, kind: 'replace'|'stop', midis?: number[], vel?: number }[]} */
  const midiList = [];
  /** @type {{ tSec: number, measureIndex: number }[]} */
  const barHighlights = [];

  normalizeAllMeasuresSlots(styleKey, timeSig);
  const beatsPerBar = getBeatCount(styleKey, timeSig);
  const carryAcrossEmptySlots =
    !STYLE_KEYS_NO_CHORD_CARRY_ON_EMPTY_BEAT.has(styleKey);
  const {
    indices: playOrder,
    truncated: expandTruncated,
    navWarning,
  } = expandPlayOrder(meas);
  const orderLen = playOrder.length;
  if (expandTruncated) {
    const msg = "Repeat expansion hit a safety limit; check repeat barlines.";
    const lines = warnOnce ? warnOnce.split("\n") : [];
    if (!lines.includes(msg)) lines.push(msg);
    warnOnce = lines.join("\n");
  }
  if (navWarning) {
    const lines = warnOnce ? warnOnce.split("\n") : [];
    for (const line of navWarning.split("\n")) {
      if (line && !lines.includes(line)) lines.push(line);
    }
    warnOnce = lines.join("\n");
  }

  const minHold = 0.025;
  /** Below 100% beat length, each struck beat is its own short note (no merging across beats). */
  const guitarStaccato = sustainPct < 1;
  const bassStaccato = bassSustainPct < 1;

  for (let pass = 0; pass < repeats; pass++) {
    for (let step = 0; step < orderLen; step++) {
      if (requirePlayingCheck && !playing) return null;

      const i = playOrder[step];
      const m = meas[i];
      const role = drumRoleForBar(step, orderLen, pass, repeats);
      const { list, fallbackNote } = pickDrumCandidates(
        styleKey,
        timeSig,
        role,
        tempo,
      );
      if (fallbackNote) {
        const lines = warnOnce ? warnOnce.split("\n") : [];
        if (!lines.includes(fallbackNote)) lines.push(fallbackNote);
        warnOnce = lines.join("\n");
      }

      const entry = pickOneDrumEntry(
        list,
        role === "fill" || role === "middle"
          ? Math.random() < 0.5
            ? "a"
            : null
          : null,
      );

      let barDur = null;
      let drumBuf = null;
      let drumRate = 1;
      if (entry) {
        try {
          drumBuf = await getDrumBuffer(decodeCtx, entry.file);
          drumRate = tempo / entry.bpm;
          barDur = drumBuf.duration / entry.bars / drumRate;
        } catch (_) {
          drumBuf = null;
        }
      }
      if (barDur == null) {
        barDur = (60 / tempo) * 4;
        const [nNum, nDen] = timeSig.split("/").map(Number);
        if (nNum && nDen) barDur = (60 / tempo) * nNum * (4 / nDen);
      }
      if (m.symbols.includes("fermata")) barDur *= 1.75;

      const slots = getSlotsForMeasure(meas, i, beatsPerBar);
      const noBarChord = m.symbols.includes("noChord");
      const barIsChordRest = noBarChord || measureSlotsAreAllEmpty(slots);

      let measureEmbellishMode = null;
      if (
        embellishOn &&
        !barIsChordRest &&
        Math.random() < EMBELLISH_MEASURE_CHANCE
      ) {
        measureEmbellishMode = Math.random() < 0.5 ? "suspension" : "added";
      }

      const tStart = tNext;
      const tEnd = tStart + barDur;
      barHighlights.push({ tSec: tStart, measureIndex: i });

      if (drumBuf && entry) {
        drums.push({
          buffer: drumBuf,
          rate: drumRate,
          tStart,
          tEnd,
        });
      }

      let simCarry = carryChord;
      /** @type {(string | null)[]} */
      const beatChords = [];
      for (let bb = 0; bb < beatsPerBar; bb++) {
        let cs = null;
        if (!barIsChordRest) {
          cs = chordForBeatInBar(slots, bb, simCarry, carryAcrossEmptySlots);
          if (cs) simCarry = cs;
        }
        beatChords.push(cs);
      }
      const barBassWalk =
        !barIsChordRest &&
        beatsPerBar % 2 === 0 &&
        Math.random() < BASS_WALK_CHANCE;

      if (bassVolumePct > 0 && barIsChordRest) {
        pushMidiStopForBacking(midiList, tStart, sr, BASS_LINE_CHANNEL);
      }

      let lastStrikeKeyInBar = null;
      /** @type {{ kind: "single", midis: number[] } | null} */
      let lastChordPlanInBar = null;

      /** Consecutive beats with the same chord share one “replace”; note-off is deferred so length > 100% beat works. */
      let gSegStrikeNorm = /** @type {string | null} */ (null);
      let gOffSec = /** @type {number | null} */ (null);
      /** Same MIDI pitch on consecutive beats shares one bass note + one release. */
      let bSegMidi = /** @type {number | null} */ (null);
      let bOffSec = /** @type {number | null} */ (null);

      for (let b = 0; b < beatsPerBar; b++) {
        const beatLen = barDur / beatsPerBar;
        const tBeat0 = tStart + beatLen * b;
        const relG = Math.min(
          tEnd - 0.004,
          tBeat0 + Math.max(minHold, beatLen * sustainPct),
        );
        const relB = Math.min(
          tEnd - 0.002,
          tBeat0 + Math.max(minHold, beatLen * bassSustainPct),
        );
        let chordStr = null;
        if (!barIsChordRest) {
          chordStr = chordForBeatInBar(
            slots,
            b,
            carryChord,
            carryAcrossEmptySlots,
          );
          if (chordStr) carryChord = chordStr;
        }

        const strike = chordStr;
        const beatNum = b + 1;
        const idx = i;

        /** @type {{ kind: "single", midis: number[] } | null} */
        let chordPlayPlan = null;
        let strikeErrMsg = null;
        if (strike) {
          const emMode = measureEmbellishMode;
          const cacheKey = `${strike.trim().replace(/\s+/g, "")}|${emMode ?? "none"}`;
          try {
            let baseMidis = chordSymbolToMidi(strike);
            if (emMode === "added") {
              baseMidis = applyAddedTonesToMidis(strike, baseMidis);
            }

            if (cacheKey === lastStrikeKeyInBar && lastChordPlanInBar) {
              chordPlayPlan = cloneChordPlayPlan(lastChordPlanInBar);
            } else {
              const { midis: resolved } = randomInversionVoicing(baseMidis);
              /** @type {{ kind: "single", midis: number[] }} */
              let plan = { kind: "single", midis: resolved };

              if (emMode === "suspension") {
                const parts = splitRoot(primaryChordSymbolForPlayback(strike));
                if (parts) {
                  const sus = replaceThirdWithSuspension(
                    resolved,
                    parts.root,
                    Math.random() < 0.5,
                  );
                  if (
                    sus.length === resolved.length &&
                    sus.some((n, j) => n !== resolved[j])
                  ) {
                    plan = { kind: "single", midis: sus };
                  }
                }
              }

              lastStrikeKeyInBar = cacheKey;
              lastChordPlanInBar = plan;
              chordPlayPlan = cloneChordPlayPlan(plan);
            }
          } catch (e) {
            lastStrikeKeyInBar = null;
            lastChordPlanInBar = null;
            strikeErrMsg = String(e.message || e);
          }
        } else {
          lastStrikeKeyInBar = null;
          lastChordPlanInBar = null;
        }

        if (strikeErrMsg) {
          pushMidiStopForBacking(midiList, tBeat0, sr);
          gSegStrikeNorm = null;
          gOffSec = null;
          const msg = `Bar ${idx + 1} beat ${beatNum}: ${strikeErrMsg}`;
          const lines = warnOnce ? warnOnce.split("\n") : [];
          if (!lines.includes(msg)) lines.push(msg);
          warnOnce = lines.join("\n");
        } else if (!chordPlayPlan?.midis.length) {
          const killGuitarSeg =
            (carryAcrossEmptySlots && sustainPct <= 1) ||
            gSegStrikeNorm == null;
          if (killGuitarSeg) {
            pushMidiStopForBacking(midiList, tBeat0, sr);
            gSegStrikeNorm = null;
            gOffSec = null;
          }
        } else {
          const strikeNorm = strike.trim().replace(/\s+/g, "");
          if (guitarStaccato) {
            pushMidiReplaceForBacking(
              midiList,
              tBeat0,
              sr,
              chordPlayPlan.midis,
              92,
            );
            gSegStrikeNorm = strikeNorm;
            pushMidiStopForBacking(midiList, relG, sr);
            gOffSec = null;
          } else if (strikeNorm !== gSegStrikeNorm) {
            pushMidiReplaceForBacking(
              midiList,
              tBeat0,
              sr,
              chordPlayPlan.midis,
              92,
            );
            gSegStrikeNorm = strikeNorm;
            gOffSec = relG;
          } else {
            gOffSec = Math.max(gOffSec ?? relG, relG);
          }
        }

        if (bassVolumePct > 0 && !barIsChordRest) {
          let bassMidi = null;
          const strikeB = beatChords[b];
          if (strikeB) {
            try {
              if (beatsPerBar % 2 === 1) {
                const tr = chordSymbolToBassTriadMidis(strikeB);
                if (tr) bassMidi = tr[b % 3];
              } else if (barBassWalk) {
                const tr = chordSymbolToBassTriadMidis(strikeB);
                if (tr) bassMidi = tr[b % 3];
              } else {
                const b0 = b - (b % 2);
                const strikePair = beatChords[b0];
                if (strikePair) {
                  const tr = chordSymbolToBassTriadMidis(strikePair);
                  if (tr) bassMidi = tr[Math.floor(b / 2) % 3];
                }
              }
            } catch (_) {
              bassMidi = null;
            }
          }
          const bassVel = 100;
          if (bassMidi != null) {
            if (bassStaccato) {
              pushMidiReplaceForBacking(
                midiList,
                tBeat0,
                sr,
                [bassMidi],
                bassVel,
                BASS_LINE_CHANNEL,
              );
              bSegMidi = bassMidi;
              pushMidiStopForBacking(midiList, relB, sr, BASS_LINE_CHANNEL);
              bOffSec = null;
            } else if (bassMidi !== bSegMidi) {
              pushMidiReplaceForBacking(
                midiList,
                tBeat0,
                sr,
                [bassMidi],
                bassVel,
                BASS_LINE_CHANNEL,
              );
              bSegMidi = bassMidi;
              bOffSec = relB;
            } else {
              bOffSec = Math.max(bOffSec ?? relB, relB);
            }
          } else {
            const killBassSustain =
              (carryAcrossEmptySlots && bassSustainPct <= 1) ||
              bSegMidi == null;
            if (killBassSustain) {
              pushMidiStopForBacking(midiList, tBeat0, sr, BASS_LINE_CHANNEL);
              bSegMidi = null;
              bOffSec = null;
            }
          }
        }
      }

      if (gOffSec != null) {
        pushMidiStopForBacking(midiList, gOffSec, sr);
      }
      if (bassVolumePct > 0 && bOffSec != null) {
        pushMidiStopForBacking(midiList, bOffSec, sr, BASS_LINE_CHANNEL);
      }

      pushMidiStopForBacking(midiList, tEnd, sr);
      if (bassVolumePct > 0) {
        pushMidiStopForBacking(midiList, tEnd, sr, BASS_LINE_CHANNEL);
      }
      tNext = tEnd;
      globalBar++;
    }
  }

  midiList.sort(
    (a, b) => a.sample - b.sample || a.channel - b.channel || a.pri - b.pri,
  );

  return {
    sampleRate: sr,
    durationSec: tNext,
    tailSec,
    warnOnce,
    drums,
    midiList,
    barHighlights,
    totalBars: globalBar,
  };
}

type BackingTrackPlan = NonNullable<
  Awaited<ReturnType<typeof buildBackingTrackPlan>>
>;

/**
 * Renders drums + SoundFont guitar and bass into one stereo buffer (aligned sample clocks).
 * Guitar (ch 0) and bass (ch 1) use separate gain factors after processSplit.
 */
async function renderOfflineBackingBuffer(
  plan,
  chordGainLinear,
  drumGainLinear,
  bassGainLinear,
) {
  const sr = plan.sampleRate;
  const lengthSamples = Math.ceil((plan.durationSec + plan.tailSec) * sr);
  const offline = new OfflineAudioContext(2, lengthSamples, sr);

  const masterDrum = offline.createGain();
  masterDrum.gain.value = drumGainLinear;
  masterDrum.connect(offline.destination);

  const masterSynth = offline.createGain();
  masterSynth.gain.value = 1;
  masterSynth.connect(offline.destination);

  for (const d of plan.drums) {
    try {
      const src = offline.createBufferSource();
      src.buffer = d.buffer;
      src.playbackRate.value = d.rate;
      src.connect(masterDrum);
      const clipEnd = d.tStart + d.buffer.duration / d.rate;
      const stopAt = Math.min(d.tEnd, clipEnd);
      if (stopAt <= d.tStart) continue;
      src.start(d.tStart);
      src.stop(stopAt);
    } catch (_) {
      /* skip bad drum segment */
    }
  }

  const synthOff = await createSynthForSampleRate(
    sr,
    getChordInstrumentSubstr(),
    getBassInstrumentSubstr(),
  );
  prewarmSynthOfflineQuick(synthOff);

  const bufSize = 512;
  const padLen = Math.ceil(lengthSamples / bufSize) * bufSize;
  const stemL = new Float32Array(padLen);
  const stemR = new Float32Array(padLen);
  const guitarL = new Float32Array(bufSize);
  const guitarR = new Float32Array(bufSize);
  const bassLo = new Float32Array(bufSize);
  const bassRo = new Float32Array(bufSize);
  const fxL = new Float32Array(bufSize);
  const fxR = new Float32Array(bufSize);
  const midiList = plan.midiList;
  let midiIx = 0;
  let globalSample = 0;

  while (globalSample < padLen) {
    const N = bufSize;
    guitarL.fill(0);
    guitarR.fill(0);
    bassLo.fill(0);
    bassRo.fill(0);
    fxL.fill(0);
    fxR.fill(0);
    for (let off = 0; off < N; off += RENDER_QUANTUM) {
      const qAbs = globalSample + off;
      while (midiIx < midiList.length && midiList[midiIx].sample < qAbs) {
        const ev = midiList[midiIx++];
        const ch = ev.channel ?? 0;
        if (ev.kind === "stop") {
          backingStopAllOnChannel(synthOff, ch);
        } else if (ev.kind === "replace") {
          backingStopAllOnChannel(synthOff, ch);
          for (const n of ev.midis) backingNoteOn(synthOff, ch, n, ev.vel);
        }
      }
      while (midiIx < midiList.length && midiList[midiIx].sample === qAbs) {
        const ev = midiList[midiIx++];
        const ch = ev.channel ?? 0;
        if (ev.kind === "stop") {
          backingStopAllOnChannel(synthOff, ch);
        } else if (ev.kind === "replace") {
          backingStopAllOnChannel(synthOff, ch);
          for (const n of ev.midis) backingNoteOn(synthOff, ch, n, ev.vel);
        }
      }
      const gL = guitarL.subarray(off, off + RENDER_QUANTUM);
      const gR = guitarR.subarray(off, off + RENDER_QUANTUM);
      const bL = bassLo.subarray(off, off + RENDER_QUANTUM);
      const bR = bassRo.subarray(off, off + RENDER_QUANTUM);
      const eL = fxL.subarray(off, off + RENDER_QUANTUM);
      const eR = fxR.subarray(off, off + RENDER_QUANTUM);
      gL.fill(0);
      gR.fill(0);
      bL.fill(0);
      bR.fill(0);
      eL.fill(0);
      eR.fill(0);
      synthOff.processSplit(
        [
          [gL, gR],
          [bL, bR],
        ],
        eL,
        eR,
        0,
        RENDER_QUANTUM,
      );
      for (let i = 0; i < RENDER_QUANTUM; i++) {
        const j = off + i;
        stemL[globalSample + j] =
          chordGainLinear * gL[i] + bassGainLinear * bL[i];
        stemR[globalSample + j] =
          chordGainLinear * gR[i] + bassGainLinear * bR[i];
      }
    }
    globalSample += N;
  }

  const synthBuf = offline.createBuffer(2, lengthSamples, sr);
  synthBuf.copyToChannel(stemL.subarray(0, lengthSamples), 0, 0);
  synthBuf.copyToChannel(stemR.subarray(0, lengthSamples), 1, 0);
  const synthSrc = offline.createBufferSource();
  synthSrc.buffer = synthBuf;
  synthSrc.connect(masterSynth);
  synthSrc.start(0);

  const rendered = await offline.startRendering();
  try {
    synthOff.midiChannels[0].stopAllNotes(true);
    synthOff.midiChannels[BASS_LINE_CHANNEL].stopAllNotes(true);
  } catch (_) {}
  return rendered;
}

/**
 * Prepends the same count-in metronome as live play, then the backing buffer (chart starts after count-in).
 * @param {AudioBuffer} backing
 * @param {{ decodeCtx: AudioContext, tempo: number, beatsPerBar: number, drumGainLinear: number }} opts
 */
async function prependMetronomePrerollToBuffer(backing, opts) {
  const { decodeCtx, tempo, beatsPerBar, drumGainLinear } = opts;
  const sr = backing.sampleRate;
  const countInMeasures = tempo >= METRONOME_HIGH_TEMPO_BPM ? 2 : 1;
  const countInBeats = beatsPerBar * countInMeasures;
  const beatDurSec = 60 / tempo;
  const prerollSec = countInBeats * beatDurSec;
  const prerollSamples = Math.ceil(prerollSec * sr);
  const totalSamples = prerollSamples + backing.length;

  const [cowbellBuf, rimBuf] = await Promise.all([
    getDrumBuffer(decodeCtx, METRONOME_COWBELL),
    getDrumBuffer(decodeCtx, METRONOME_RIM),
  ]);

  const offline = new OfflineAudioContext(2, totalSamples, sr);
  const mGain = offline.createGain();
  mGain.gain.value = Math.max(0, Math.min(1, drumGainLinear));
  mGain.connect(offline.destination);

  for (let i = 0; i < countInBeats; i++) {
    const buf = i % beatsPerBar === 0 ? cowbellBuf : rimBuf;
    const src = offline.createBufferSource();
    src.buffer = buf;
    src.connect(mGain);
    src.start(i * beatDurSec);
  }

  const backSrc = offline.createBufferSource();
  backSrc.buffer = backing;
  backSrc.connect(offline.destination);
  backSrc.start(prerollSec);

  return offline.startRendering();
}

function applyMixFromControls() {
  const cv = chordVolEl?.valueAsNumber;
  const dv = drumVolEl?.valueAsNumber;
  if (gainNode != null && Number.isFinite(cv)) {
    gainNode.gain.value = Math.max(0, Math.min(1, (cv / 100) * CHORD_GAIN_MAX));
  }
  if (drumGain != null && Number.isFinite(dv)) {
    drumGain.gain.value = Math.max(0, Math.min(1, (dv / 100) * DRUM_GAIN_MAX));
  }
}

function updateMixReadouts() {
  if (chordVolOutEl && chordVolEl)
    chordVolOutEl.textContent = t("percentReadout.percent", {
      n: chordVolEl.value,
    });
  if (drumVolOutEl && drumVolEl)
    drumVolOutEl.textContent = t("percentReadout.percent", {
      n: drumVolEl.value,
    });
  if (bassVolOutEl && bassVolEl)
    bassVolOutEl.textContent = t("percentReadout.percent", {
      n: bassVolEl.value,
    });
  if (bassLenOutEl && bassLenEl)
    bassLenOutEl.textContent = t("percentReadout.percentOfBeat", {
      n: bassLenEl.value,
    });
  if (chordLenOutEl && chordLenEl)
    chordLenOutEl.textContent = t("percentReadout.percentOfBeat", {
      n: chordLenEl.value,
    });
}

function scheduleAtAudioTime(tAudio: number, fn: () => void) {
  if (!audioCtx) return setTimeout(fn, 0);
  const delayMs = Math.max(0, (tAudio - audioCtx.currentTime) * 1000);
  return setTimeout(fn, delayMs);
}

function hideMetronomeCountInUi() {
  if (metronomeCountInEl) metronomeCountInEl.hidden = true;
  if (metronomeDotsEl) metronomeDotsEl.innerHTML = "";
}

function stopMetronomeCountInAudio() {
  for (const n of activeMetronomeNodes) {
    try {
      n.stop(0);
    } catch (_) {}
  }
  activeMetronomeNodes = [];
  if (metronomeCountInGain) {
    try {
      metronomeCountInGain.disconnect();
    } catch (_) {}
    metronomeCountInGain = null;
  }
}

/**
 * Decode metronome samples (same cache as drum clips) and schedule clicks on the live graph.
 */
async function scheduleMetronomeCountInAudio({
  t0,
  beatDurSec,
  beatsPerBar,
  countInBeats,
  drumGainLinear,
  dotEls,
}) {
  const [cowbellBuf, rimBuf] = await Promise.all([
    getDrumBuffer(audioCtx, METRONOME_COWBELL),
    getDrumBuffer(audioCtx, METRONOME_RIM),
  ]);

  stopMetronomeCountInAudio();
  const mGain = audioCtx.createGain();
  mGain.gain.value = Math.max(0, Math.min(1, drumGainLinear));
  mGain.connect(audioCtx.destination);
  metronomeCountInGain = mGain;

  for (let i = 0; i < countInBeats; i++) {
    const buf = i % beatsPerBar === 0 ? cowbellBuf : rimBuf;
    const src = audioCtx.createBufferSource();
    src.buffer = buf;
    src.connect(mGain);
    const t = t0 + i * beatDurSec;
    src.start(t);
    activeMetronomeNodes.push(src);

    const dot = dotEls[i];
    if (dot) {
      playTimeouts.push(
        scheduleAtAudioTime(t + 0.02, () => {
          if (!playing) return;
          dot.classList.add("filled");
        }),
      );
    }
  }
}

/** Outer host (`#measures`); seek cursor + `measures-live-seekable` live here. */
let measuresSectionEl: HTMLElement | null = null;
/** Inner grid (`#measuresGrid`); measure cells are appended here so React commits don’t wipe them. */
let measuresEl: HTMLElement | null = null;
let metronomeCountInEl: HTMLElement | null = null;
let metronomeDotsEl: HTMLElement | null = null;
let chartHead: HTMLElement | null = null;
let statusEl: HTMLElement | null = null;
/** Desktop right-rail log (mirrors `#status`; hidden on small viewports in layout). */
let statusRailEl: HTMLElement | null = null;
let loadingBanner: HTMLElement | null = null;
let playChartBtn: HTMLButtonElement | null = null;
let stopChartBtn: HTMLButtonElement | null = null;
/** Narrow header transport (`lg:hidden`); same handlers as rail. */
let playChartBtnMobile: HTMLButtonElement | null = null;
let stopChartBtnMobile: HTMLButtonElement | null = null;

let chordChartListenersAttached = false;
let chordChartAsyncInitStarted = false;
let addMeasureBtn: HTMLButtonElement | null = null;
let tempoEl: HTMLInputElement | null = null;
let timeSigEl: HTMLSelectElement | null = null;
let keySigEl: HTMLSelectElement | null = null;
let styleSelEl: HTMLSelectElement | null = null;
let songSelectEl: HTMLSelectElement | null = null;
let songRepeatsEl: HTMLInputElement | null = null;
let drumWarnEl: HTMLElement | null = null;
let chordVolEl: HTMLInputElement | null = null;
let drumVolEl: HTMLInputElement | null = null;
let chordLenEl: HTMLInputElement | null = null;
let chordVolOutEl: HTMLElement | null = null;
let drumVolOutEl: HTMLElement | null = null;
let chordLenOutEl: HTMLElement | null = null;
let bassVolEl: HTMLInputElement | null = null;
let bassVolOutEl: HTMLElement | null = null;
let bassLenEl: HTMLInputElement | null = null;
let bassLenOutEl: HTMLElement | null = null;
let embellishOnEl: HTMLInputElement | null = null;
let chordInstrumentEl: HTMLSelectElement | null = null;
let bassInstrumentEl: HTMLSelectElement | null = null;
let btnDeleteSong: HTMLButtonElement | null = null;
let btnNewSong: HTMLButtonElement | null = null;
let btnSaveSong: HTMLButtonElement | null = null;
let btnImportIreal: HTMLButtonElement | null = null;
let btnExportIreal: HTMLButtonElement | null = null;
let btnExportMp3: HTMLButtonElement | null = null;

function applyToolbarDisabledPatch(patch: ToolbarDisabledPatch): void {
  if (patch.playChart !== undefined) {
    if (playChartBtn) playChartBtn.disabled = patch.playChart;
    if (playChartBtnMobile) playChartBtnMobile.disabled = patch.playChart;
  }
  if (patch.stopChart !== undefined) {
    if (stopChartBtn) stopChartBtn.disabled = patch.stopChart;
    if (stopChartBtnMobile) stopChartBtnMobile.disabled = patch.stopChart;
  }
  if (patch.exportMp3 !== undefined && btnExportMp3) {
    btnExportMp3.disabled = patch.exportMp3;
  }
  if (patch.deleteSong !== undefined && btnDeleteSong) {
    btnDeleteSong.disabled = patch.deleteSong;
  }
  chordChartUiBridge?.patchToolbarDisabled?.(patch);
}

function populateInstrumentSelects() {
  const loc = getLocaleSnapshot();
  if (chordInstrumentEl) {
    chordInstrumentEl.innerHTML = "";
    for (const o of CHORD_INSTRUMENT_OPTIONS) {
      const opt = document.createElement("option");
      opt.value = o.value;
      opt.textContent = localizeDigitRunsInString(o.label, loc);
      chordInstrumentEl.appendChild(opt);
    }
    chordInstrumentEl.value = DEFAULT_CHORD_PRESET;
  }
  if (bassInstrumentEl) {
    bassInstrumentEl.innerHTML = "";
    for (const o of BASS_INSTRUMENT_OPTIONS) {
      const opt = document.createElement("option");
      opt.value = o.value;
      opt.textContent = localizeDigitRunsInString(o.label, loc);
      bassInstrumentEl.appendChild(opt);
    }
    bassInstrumentEl.value = DEFAULT_BASS_PRESET;
  }
}

function normalizeStoredInstrument(value, options, fallback) {
  const v = String(value ?? "").trim();
  if (v && options.some((o) => o.value === v)) return v;
  return fallback;
}

function getChordInstrumentSubstr() {
  const v = chordInstrumentEl?.value?.trim();
  return normalizeStoredInstrument(
    v,
    CHORD_INSTRUMENT_OPTIONS,
    DEFAULT_CHORD_PRESET,
  );
}

function getBassInstrumentSubstr() {
  const v = bassInstrumentEl?.value?.trim();
  return normalizeStoredInstrument(
    v,
    BASS_INSTRUMENT_OPTIONS,
    DEFAULT_BASS_PRESET,
  );
}

function applyLiveSynthPatches() {
  const g = getChordInstrumentSubstr();
  const b = getBassInstrumentSubstr();
  try {
    if (synthWorkletNode) {
      synthWorkletNode.port.postMessage({
        type: "setPatches",
        guitarPresetSubstr: g,
        bassPresetSubstr: b,
      });
    }
    if (synth) {
      applyPatchesToSynthInstance(synth, g, b);
    }
  } catch (err) {
    setStatus(String(err?.message || err), true);
  }
}

function loadMixPrefsFromStorage() {
  try {
    const raw = localStorage.getItem(MIX_PREFS_KEY);
    if (!raw) return;
    const d = JSON.parse(raw);
    const setVol = (el, v) => {
      if (!el || typeof v !== "number" || !Number.isFinite(v)) return;
      el.value = String(Math.round(Math.max(0, Math.min(100, v))));
      el.dispatchEvent(new Event("input", { bubbles: true }));
    };
    const setNoteLen = (el, v) => {
      if (!el || typeof v !== "number" || !Number.isFinite(v)) return;
      el.value = String(clampNoteLenPct(Math.round(v)));
      el.dispatchEvent(new Event("input", { bubbles: true }));
    };
    setVol(chordVolEl, d.chordVol);
    setVol(drumVolEl, d.drumVol);
    setVol(bassVolEl, d.bassVol);
    setNoteLen(chordLenEl, d.chordLen);
    setNoteLen(bassLenEl, d.bassLen);
    if (embellishOnEl && typeof d.embellishOn === "boolean") {
      embellishOnEl.checked = d.embellishOn;
    }
    if (chordInstrumentEl) {
      chordInstrumentEl.value = normalizeStoredInstrument(
        d.chordInstrument,
        CHORD_INSTRUMENT_OPTIONS,
        DEFAULT_CHORD_PRESET,
      );
    }
    if (bassInstrumentEl) {
      bassInstrumentEl.value = normalizeStoredInstrument(
        d.bassInstrument,
        BASS_INSTRUMENT_OPTIONS,
        DEFAULT_BASS_PRESET,
      );
    }
  } catch (_) {}
}

function saveMixPrefsToStorage() {
  try {
    const cv = chordVolEl?.valueAsNumber;
    const dv = drumVolEl?.valueAsNumber;
    const bv = bassVolEl?.valueAsNumber;
    const cl = chordLenEl?.valueAsNumber;
    const bl = bassLenEl?.valueAsNumber;
    localStorage.setItem(
      MIX_PREFS_KEY,
      JSON.stringify({
        chordVol: Number.isFinite(cv) ? cv : 51,
        drumVol: Number.isFinite(dv) ? dv : 65,
        bassVol: Number.isFinite(bv) ? bv : 55,
        chordLen: clampNoteLenPct(Number.isFinite(cl) ? cl : 80),
        bassLen: clampNoteLenPct(Number.isFinite(bl) ? bl : 45),
        embellishOn: !!embellishOnEl?.checked,
        chordInstrument: getChordInstrumentSubstr(),
        bassInstrument: getBassInstrumentSubstr(),
      }),
    );
  } catch (_) {}
}

/** @type {{ slots: string[], symbols: string[] }[]} */
let measures = [
  { slots: ["D-7", "", "", ""], symbols: [] },
  { slots: ["G7", "", "", ""], symbols: [] },
  { slots: ["C^7", "", "", ""], symbols: [] },
  { slots: ["C^7", "", "", ""], symbols: ["rehearseA"] },
];

/** @type {{ title: string, composer: string, style: string, key: string, transpose: string, music: string }[]} */
let defaultSongList = [];

/**
 * @typedef {{
 *   id: string,
 *   title: string,
 *   composer: string,
 *   styleLabel: string,
 *   styleKey: string,
 *   iRealKey: string,
 *   transpose: string,
 *   music: string,
 *   timeSig: string,
 *   tempo: number,
 *   measures: { slots: string[], symbols: string[] }[]
 * }} StoredUserSong
 */

/** @type {StoredUserSong[]} */
let userSongs = [];

let playing = false;
/**
 * True while `playChart()` is past its entry guard but before it finishes — covers the async gap
 * before `playing` is set, so a second click cannot start a duplicate backing render / buffer.
 */
let playChartInFlight = false;
/** True while `resumePlayChart()` is past its entry guard but before it finishes — avoids `playChart()` clearing caches mid-await. */
let resumePlayChartInFlight = false;
/** True between pause and resume; keeps last highlight and replay offset. */
let playbackPaused = false;
/** Grid `data-index` of the bar shown as active while paused (`null` when not paused). */
let pausedPlaybackMeasureIndex: number | null = null;
/** When true, toolbar + chart editing are disabled (rendering or playing a pre-rendered buffer). */
let chartPlaybackUiLocked = false;
let playTimeouts: ReturnType<typeof setTimeout>[] = [];
let activeDrumNodes = [];
/** BufferSources scheduled for count-in clicks. */
let activeMetronomeNodes = [];
let metronomeCountInGain = null;
/** @type {AudioBufferSourceNode | null} */
let activeBackingSource = null;
/** Last live session (for pause/resume and in-buffer seek). */
let livePlaybackPlan: BackingTrackPlan | null = null;
/** @type {AudioBuffer | null} */
let liveRenderedBuffer: AudioBuffer | null = null;
let livePlaybackDrumGain = 0;
let livePlaybackStyleKey = "";
let livePlaybackTimeSig = "";
let livePlaybackTempo = 120;
/** Buffer timeline offset at `bufferPlayStartAtAudio` (seconds into rendered buffer). */
let bufferPlayOffsetSec = 0;
/** `audioCtx.currentTime` when the backing buffer segment began (after count-in). */
let bufferPlayStartAtAudio = 0;

function syncStatusElements() {
  if (typeof document === "undefined") return;
  statusEl = document.getElementById("status");
  statusRailEl = document.getElementById("status-rail");
}

function setStatus(msg: string, isError = false) {
  syncStatusElements();
  if (!statusEl && !statusRailEl) return;
  const cls = isError ? "err" : "";
  if (statusEl) {
    statusEl.textContent = msg;
    statusEl.className = cls;
  }
  if (statusRailEl) {
    statusRailEl.textContent = msg;
    // Preserve React layout classes on #status-rail; only toggle error styling.
    statusRailEl.classList.toggle("err", isError);
  }
}

function newSongId() {
  return typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID()
    : `song-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function cloneMeasures(m) {
  return JSON.parse(JSON.stringify(m));
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function loadUserLibrary() {
  try {
    const raw = localStorage.getItem(SONG_LIBRARY_KEY);
    if (!raw) {
      userSongs = [];
      return;
    }
    const d = JSON.parse(raw);
    const arr = Array.isArray(d.songs) ? d.songs : [];
    const unknown = t("songTitle.defaultComposer");
    userSongs = arr.map((s) => ({
      id: s.id || newSongId(),
      title: s.title || t("measures.untitled"),
      composer: s.composer || unknown,
      styleLabel: s.styleLabel || s.style || "Medium Swing",
      styleKey: s.styleKey || "",
      iRealKey: s.iRealKey || s.key || "C",
      transpose: s.transpose || "n",
      music: s.music || "",
      timeSig: s.timeSig || "4/4",
      tempo: Number(s.tempo) || 120,
      songRepeats:
        s.songRepeats != null
          ? Math.max(1, Math.min(32, Number(s.songRepeats) || 1))
          : 1,
      measures: Array.isArray(s.measures) ? s.measures : [],
    }));
  } catch {
    userSongs = [];
  }
}

function saveUserLibrary() {
  try {
    localStorage.setItem(
      SONG_LIBRARY_KEY,
      JSON.stringify({ version: 1, songs: userSongs }),
    );
  } catch (e) {
    setStatus(
      t("status.couldNotSaveLibrary", { message: String(e.message || e) }),
      true,
    );
  }
}

function snapshotCurrentForLibrary() {
  const sk = styleSelEl.value || drumManifest?.styleKeys?.[0] || "";
  const ts = timeSigEl.value;
  const bc = getBeatCount(sk, ts);
  return {
    styleKey: sk,
    styleLabel: sk ? styleKeyToLabel(sk) : "Medium Swing",
    iRealKey: keySigEl.value,
    transpose: "n",
    timeSig: ts,
    tempo: Math.max(20, Math.min(400, Number(tempoEl.value) || 120)),
    songRepeats: Math.max(1, Math.min(32, Number(songRepeatsEl?.value) || 1)),
    measures: cloneMeasures(measures),
    music: appMeasuresToIRealMusic(measures, ts, bc),
  };
}

function buildUserSongFromIRealParsed(s) {
  const parsed = parseIRealMeasuresOnly(s.music);
  const ts = iRealTsToTimeSig(parsed.timeSignature);
  const tsOk = TIME_SIGNATURES.includes(ts) ? ts : "4/4";
  const styleForDrums = s.playbackStyle || s.style;
  const sk =
    matchStyleKey(styleForDrums, drumManifest?.styleKeys) ||
    styleSelEl.value ||
    drumManifest?.styleKeys?.[0] ||
    "";
  const bc = getBeatCount(sk, tsOk);
  const tempo =
    s.playbackTempo != null && s.playbackTempo > 0
      ? Math.max(20, Math.min(400, s.playbackTempo))
      : guessBpmFromStyle(styleForDrums);
  const extraRep = parseInt(String(s.playbackExtra ?? "").trim(), 10);
  const songRepeats =
    Number.isFinite(extraRep) && extraRep >= 1 && extraRep <= 32 ? extraRep : 1;
  return {
    id: newSongId(),
    title: s.title,
    composer: s.composer,
    styleLabel: styleForDrums,
    styleKey: sk,
    iRealKey: s.key,
    transpose: s.transpose || "n",
    music: s.music,
    timeSig: tsOk,
    tempo,
    songRepeats,
    measures: iRealMeasuresToAppMeasures(
      parsed.measures,
      bc,
      parsed.barSymbols,
    ),
  };
}

function getCurrentSongTitleComposer() {
  const v = songSelectEl?.value?.trim() || "";
  const scratch = () => ({
    title: t("songSelect.scratchChartTitle"),
    composer: t("songSelect.composerDash"),
  });
  const unknown = t("songTitle.defaultComposer");
  if (!v || v === "_empty") {
    return scratch();
  }
  if (v.startsWith("builtin:")) {
    const i = Number(v.slice(8));
    const s = defaultSongList[i];
    if (!s) return scratch();
    const composer = (s.composer || unknown).trim() || unknown;
    return { title: s.title, composer };
  }
  if (v.startsWith("user:")) {
    const s = userSongs.find((x) => x.id === v.slice(5));
    if (!s) return scratch();
    const composer = (s.composer || unknown).trim() || unknown;
    return { title: s.title, composer };
  }
  return scratch();
}

function rebuildSongSelectList(preferredValue) {
  const prev = preferredValue ?? songSelectEl?.value ?? "";
  if (!songSelectEl) return;
  songSelectEl.innerHTML = "";
  const scratch = document.createElement("option");
  scratch.value = "";
  scratch.textContent = t("songSelect.scratch");
  songSelectEl.appendChild(scratch);

  if (defaultSongList.length) {
    const g = document.createElement("optgroup");
    g.label = t("songSelect.bundle");
    defaultSongList.forEach((s, i) => {
      const o = document.createElement("option");
      o.value = `builtin:${i}`;
      const unknown = t("songTitle.defaultComposer");
      const composer = (s.composer || unknown).trim() || unknown;
      o.textContent = `${s.title} — ${composer}`;
      g.appendChild(o);
    });
    songSelectEl.appendChild(g);
  }

  const g2 = document.createElement("optgroup");
  g2.label = t("songSelect.myLibrary");
  if (userSongs.length === 0) {
    const o = document.createElement("option");
    o.disabled = true;
    o.value = "_empty";
    o.textContent = t("songSelect.empty");
    g2.appendChild(o);
  } else {
    userSongs.forEach((s) => {
      const o = document.createElement("option");
      o.value = `user:${s.id}`;
      const unknown = t("songTitle.defaultComposer");
      const composer = (s.composer || unknown).trim() || unknown;
      o.textContent = `${s.title} — ${composer}`;
      g2.appendChild(o);
    });
  }
  songSelectEl.appendChild(g2);

  songSelectEl.disabled = !!chartPlaybackUiLocked;
  if (prev && [...songSelectEl.options].some((o) => o.value === prev)) {
    songSelectEl.value = prev;
  }
  updateSongActionState();
}

function updateSongActionState() {
  const v = songSelectEl?.value || "";
  if (btnDeleteSong) {
    applyToolbarDisabledPatch({
      deleteSong: chartPlaybackUiLocked || !v.startsWith("user:"),
    });
  }
}

function applyBuiltInSong(index) {
  if (!songSelectEl || defaultSongList.length === 0) return;
  const i = Number(index);
  if (!Number.isFinite(i) || i < 0 || i >= defaultSongList.length) return;
  const song = defaultSongList[i];
  let rawMeasures: (string | null)[][];
  let tsRaw: string | null;
  let parsedBarSymbols: string[][] | undefined;
  try {
    const parsed = parseIRealMeasuresOnly(song.music);
    rawMeasures = parsed.measures;
    tsRaw = parsed.timeSignature;
    parsedBarSymbols = parsed.barSymbols;
  } catch (err) {
    setStatus(
      t("errors.parseSong", {
        title: song.title,
        message: String(err.message || err),
      }),
      true,
    );
    return;
  }
  const ts = iRealTsToTimeSig(tsRaw);
  if (TIME_SIGNATURES.includes(ts)) timeSigEl.value = ts;
  const ik = String(song.key || "C").trim();
  if (KEYS.includes(ik)) keySigEl.value = ik;
  else {
    const { letter } = parseIRealKey(ik);
    const minorKey = `${letter}-`;
    if (KEYS.includes(minorKey)) keySigEl.value = minorKey;
    else if (KEYS.includes(letter)) keySigEl.value = letter;
  }
  const sk = matchStyleKey(song.style, drumManifest?.styleKeys);
  if (sk) styleSelEl.value = sk;
  const beatCount = getBeatCount(styleSelEl.value, timeSigEl.value);
  measures = iRealMeasuresToAppMeasures(
    rawMeasures,
    beatCount,
    parsedBarSymbols,
  );
  normalizeAllMeasuresSlots(styleSelEl.value, timeSigEl.value);
  tempoEl.value = String(guessBpmFromStyle(song.style));
  if (songRepeatsEl) songRepeatsEl.value = "1";
  renderMeasures();
  updateChartHead();
  updateDrumWarning();
  setStatus(
    t("errors.loadedWithCaveat", {
      title: song.title,
      composer: song.composer,
    }),
  );
}

function applyUserSong(id) {
  const s = userSongs.find((x) => x.id === id);
  if (!s) return;
  const tsOk = TIME_SIGNATURES.includes(s.timeSig) ? s.timeSig : "4/4";
  timeSigEl.value = tsOk;
  const ik = String(s.iRealKey || "C").trim();
  if (KEYS.includes(ik)) keySigEl.value = ik;
  else {
    const { letter } = parseIRealKey(ik);
    const minorKey = `${letter}-`;
    if (KEYS.includes(minorKey)) keySigEl.value = minorKey;
    else if (KEYS.includes(letter)) keySigEl.value = letter;
  }
  let sk = s.styleKey;
  if (!sk || !drumManifest?.styleKeys?.includes(sk)) {
    sk =
      matchStyleKey(s.styleLabel, drumManifest?.styleKeys) || styleSelEl.value;
  }
  if (sk && drumManifest?.styleKeys?.includes(sk)) styleSelEl.value = sk;
  tempoEl.value = String(s.tempo || 120);
  if (songRepeatsEl) {
    songRepeatsEl.value = String(
      Math.max(1, Math.min(32, Number(s.songRepeats) || 1)),
    );
  }
  if (Array.isArray(s.measures) && s.measures.length) {
    measures = cloneMeasures(s.measures);
  } else if (s.music) {
    try {
      const parsed = parseIRealMeasuresOnly(s.music);
      const bc = getBeatCount(styleSelEl.value, timeSigEl.value);
      measures = iRealMeasuresToAppMeasures(
        parsed.measures,
        bc,
        parsed.barSymbols,
      );
    } catch (err) {
      setStatus(
        t("errors.parseStored", {
          title: s.title,
          message: String(err.message || err),
        }),
        true,
      );
      return;
    }
  } else {
    measures = [
      {
        slots: Array(getBeatCount(styleSelEl.value, timeSigEl.value)).fill(""),
        symbols: [],
      },
    ];
  }
  normalizeAllMeasuresSlots(styleSelEl.value, timeSigEl.value);
  renderMeasures();
  updateChartHead();
  updateDrumWarning();
  const unknown = t("songTitle.defaultComposer");
  const composer = (s.composer || unknown).trim() || unknown;
  setStatus(
    t("status.loadedFromLibrary", {
      title: s.title,
      composer,
    }),
  );
}

function drumRoleForBar(stepInOrder, orderLen, passIndex, totalPasses) {
  if (stepInOrder === 0) return "first";
  if (stepInOrder === orderLen - 1 && passIndex === totalPasses - 1)
    return "stop";
  if (stepInOrder > 0 && stepInOrder % 4 === 3) return "fill";
  return "middle";
}

function measureCellClass(sym) {
  const c = ["measure-cell"];
  if (sym.includes("leftBarSingle")) c.push("bl-single");
  if (sym.includes("rightBarSingle")) c.push("br-single");
  if (sym.includes("leftBarDouble")) c.push("bl-double");
  if (sym.includes("rightBarDouble")) c.push("br-double");
  if (sym.includes("leftRepeat")) c.push("bl-repeat");
  if (sym.includes("rightRepeat")) c.push("br-repeat");
  return c.join(" ");
}

function rehearsalTag(symbols) {
  const order = [
    ["rehearseIntro", "Intro"],
    ["rehearseVerse", "Verse"],
    ["rehearseSegno", "Segno"],
    ["rehearseCoda", "Coda"],
    ["rehearseA", "A"],
    ["rehearseB", "B"],
    ["rehearseC", "C"],
    ["rehearseD", "D"],
  ];
  for (const [id, lab] of order) {
    if (symbols.includes(id)) return lab;
  }
  return "";
}

function endingTag(symbols) {
  if (symbols.includes("ending1")) return "1.";
  if (symbols.includes("ending2")) return "2.";
  if (symbols.includes("ending3")) return "3.";
  if (symbols.includes("endingOpen")) return "End";
  return "";
}

/** Short label for D.C. / D.S. / Fine navigation symbols (shown on the measure). */
function jumpNavTag(symbols) {
  if (symbols.includes("fine")) return "fine";
  if (symbols.includes("dsAlCoda")) return "D.S. al Coda";
  if (symbols.includes("dcAlCoda")) return "D.C. al Coda";
  if (symbols.includes("dsAlFine")) return "D.S. al Fine";
  if (symbols.includes("dcAlFine")) return "D.C. al Fine";
  return "";
}

function renderMeasures() {
  if (!measuresEl || !styleSelEl || !timeSigEl) return;
  disposeAddSymbolSelectRoots();
  normalizeAllMeasuresSlots(styleSelEl.value, timeSigEl.value);
  const beatCount = getBeatCount(styleSelEl.value, timeSigEl.value);
  measuresEl.innerHTML = "";
  measures.forEach((m, i) => {
    const cell = document.createElement("div");
    cell.className = measureCellClass(m.symbols);
    cell.dataset.index = String(i);

    const num = document.createElement("div");
    num.className = "measure-num";
    num.textContent = formatNumberForUi(i + 1, getLocaleSnapshot());
    cell.appendChild(num);

    const rt = rehearsalTag(m.symbols);
    if (rt) {
      const el = document.createElement("div");
      el.className = "rehearse-tag";
      el.textContent = rt;
      cell.appendChild(el);
    }
    const et = endingTag(m.symbols);
    if (et) {
      const el = document.createElement("div");
      el.className = "ending-tag";
      el.textContent = et;
      cell.appendChild(el);
    }
    const jt = jumpNavTag(m.symbols);
    if (jt) {
      const el = document.createElement("div");
      el.className = "rehearse-tag jump-nav-tag";
      el.textContent = jt;
      cell.appendChild(el);
    }

    const tools = document.createElement("div");
    tools.className = "measure-tools measure-header";

    const actions = document.createElement("div");
    actions.className = "measure-header-actions";
    const mount = document.createElement("div");
    mount.className = "add-symbol-mount";
    mount.dataset.measureIndex = String(i);
    actions.appendChild(mount);

    const del = document.createElement("button");
    del.type = "button";
    del.className = "secondary danger del-measure";
    del.textContent = "✕";
    del.title = t("measures.deleteMeasureTitle");
    del.addEventListener("click", () => {
      if (measures.length <= 1) return;
      measures.splice(i, 1);
      renderMeasures();
    });
    actions.appendChild(del);
    tools.appendChild(actions);

    const chordLayer = document.createElement("div");
    chordLayer.className = "chord-layer";

    if (measureHidesChord(m.symbols)) {
      const rep = document.createElement("div");
      rep.className = "repeat-symbol-display";
      const wrap = document.createElement("div");
      wrap.className = "sym-icon-lg";
      const rid = m.symbols.includes("repeatTwoBars")
        ? "repeatTwoBars"
        : "repeatOneBar";
      wrap.innerHTML = symbolIconHtml(rid);
      rep.appendChild(wrap);
      chordLayer.appendChild(rep);
    } else {
      const beatRow = document.createElement("div");
      beatRow.className = "beat-row";
      for (let b = 0; b < beatCount; b++) {
        const slotWrap = document.createElement("div");
        slotWrap.className = "beat-slot";
        const lab = document.createElement("label");
        lab.className = "beat-slot-label-empty";
        lab.setAttribute("for", `m${i}-b${b}`);
        lab.setAttribute("aria-hidden", "true");
        const inp = document.createElement("input");
        inp.type = "text";
        inp.id = `m${i}-b${b}`;
        inp.className =
          "chord-field-beat" +
          (m.symbols.includes("invisibleRoot") ? " invis-root" : "");
        inp.value = m.slots[b] != null ? m.slots[b] : "";
        inp.placeholder = "·";
        inp.autocomplete = "off";
        inp.setAttribute(
          "aria-label",
          t("measures.chordSlotAria", { measure: i + 1, beat: b + 1 }),
        );
        inp.addEventListener("input", () => {
          measures[i].slots[b] = inp.value;
        });
        slotWrap.appendChild(lab);
        slotWrap.appendChild(inp);
        beatRow.appendChild(slotWrap);
      }
      chordLayer.appendChild(beatRow);
    }
    cell.appendChild(tools);
    cell.appendChild(chordLayer);

    const chips = document.createElement("div");
    chips.className = "symbol-chips";
    for (const sid of m.symbols) {
      const def = SYMBOL_BY_ID.get(sid);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "sym-chip";
      btn.dataset.symbolId = sid;
      btn.title = t("measures.removeSymbolChip", {
        label: def ? symbolLabelForId(sid) : sid,
      });
      const ico = symbolIconHtml(sid);
      btn.innerHTML = ico
        ? `<span class="sym-icon">${ico}</span>`
        : `<span class="sym-icon" style="font-size:0.65rem;font-weight:700">${def ? def.short : "?"}</span>`;
      btn.addEventListener("click", () => {
        measures[i].symbols = measures[i].symbols.filter((x) => x !== sid);
        renderMeasures();
      });
      chips.appendChild(btn);
    }
    cell.appendChild(chips);
    measuresEl.appendChild(cell);
  });
  mountAddSymbolSelectRoots();
  updateChartHead();
  syncMeasureEditingDisabled();
  /** Keep `pausedPlaybackMeasureIndex` from `pausePlayback` / anchor — do not recompute (differs from anchor and can jump to bar 0). */
  if (playbackPaused) {
    if (pausedPlaybackMeasureIndex == null && livePlaybackPlan) {
      pausedPlaybackMeasureIndex = initialMeasureIndexForBuffer(
        livePlaybackPlan,
        bufferPlayOffsetSec,
      );
      dbgPause("renderMeasures filled null paused index", {
        pausedPlaybackMeasureIndex,
      });
    }
    dbgPause("renderMeasures → syncPausedPlaybackHighlightToDom", {
      pausedPlaybackMeasureIndex,
    });
    syncPausedPlaybackHighlightToDom();
  }
}

function formatKeyHeadLabel(keyVal) {
  const { letter, minor } = parseIRealKey(String(keyVal || "C"));
  return minor
    ? t("keyLabel.minor", { key: letter })
    : t("keyLabel.major", { key: letter });
}

function updateChartHead() {
  if (!chartHead || !timeSigEl || !keySigEl || !styleSelEl || !tempoEl) return;
  const loc = getLocaleSnapshot();
  const ts = timeSigEl.value;
  const k = keySigEl.value;
  const st = styleSelEl.options[styleSelEl.selectedIndex]?.text ?? "";
  const meta = getCurrentSongTitleComposer();
  const tempoNum = Number(tempoEl.value);
  const tempoShown = Number.isFinite(tempoNum)
    ? formatNumberForUi(tempoNum, loc)
    : escapeHtml(String(tempoEl.value));
  chartHead.innerHTML = `
    <span>${t("chartHead.key")} <strong>${formatKeyHeadLabel(k)}</strong></span>
    <span>${t("chartHead.time")} <strong>${escapeHtml(localizeDigitRunsInString(ts, loc))}</strong></span>
    <span>${t("chartHead.style")} <strong>${escapeHtml(st)}</strong></span>
    <span>${t("chartHead.song")} <strong>${escapeHtml(meta.title)}</strong> <span class="chart-beat-hint">(${escapeHtml(meta.composer)})</span></span>
    <span>${t("chartHead.tempo")} <strong>${tempoShown}</strong> ${t("chartHead.bpm")}</span>
  `;
}

function updateDrumWarning() {
  if (!drumWarnEl || !styleSelEl || !timeSigEl) return;
  const sk = styleSelEl.value;
  const ts = timeSigEl.value;
  if (!drumManifest?.entries) {
    drumWarnEl.hidden = true;
    return;
  }
  const has = drumManifest.entries.some(
    (e) => e.styleKey === sk && e.timeSig === ts,
  );
  if (has) {
    drumWarnEl.hidden = true;
    return;
  }
  drumWarnEl.hidden = false;
  drumWarnEl.textContent = t("drum.noLoopsForStyle", {
    style: styleKeyToLabel(sk),
    meter: ts,
  });
}

async function loadDefaultSongList() {
  if (!songSelectEl) return;
  loadUserLibrary();
  try {
    const href = new URL(DEFAULT_IREAL_PLAYLIST, window.location.href).href;
    const res = await fetch(href);
    if (!res.ok) throw new Error(String(res.status));
    const text = (await res.text()).trim();
    defaultSongList = splitPlainIRealPlaylist(decodeIRealHref(text));
  } catch {
    defaultSongList = [];
  }
  rebuildSongSelectList();
  const ix = defaultSongList.findIndex((s) => s.title.includes("Minor Swing"));
  const pickBuiltin =
    ix >= 0 ? `builtin:${ix}` : defaultSongList.length ? `builtin:0` : "";
  const pickUser = userSongs[0] ? `user:${userSongs[0].id}` : "";
  const pick = pickBuiltin || pickUser;
  if (pick) {
    songSelectEl.value = pick;
    if (pick.startsWith("builtin:")) applyBuiltInSong(Number(pick.slice(8)));
    else applyUserSong(pick.slice(5));
  } else {
    songSelectEl.value = "";
  }
  updateSongActionState();
}

function openImportDialog() {
  const ta = document.getElementById("import-url-field");
  if (ta) ta.value = "";
  chordChartUiBridge?.openImportDialog();
}

function runImportFromDialog() {
  const ta = document.getElementById("import-url-field");
  const raw = ta?.value?.trim();
  if (!raw) return;
  let list: ReturnType<typeof splitPlainIRealPlaylist>;
  try {
    list = splitPlainIRealPlaylist(decodeIRealHref(raw));
  } catch (e) {
    setStatus(
      t("status.importFailed", { message: String(e.message || e) }),
      true,
    );
    return;
  }
  if (!list.length) {
    setStatus(t("status.noTunesInUrl"), true);
    return;
  }
  let added = 0;
  for (const s of list) {
    try {
      userSongs.push(buildUserSongFromIRealParsed(s));
      added++;
    } catch {
      /* skip unparseable chart */
    }
  }
  saveUserLibrary();
  const last = userSongs[userSongs.length - 1];
  rebuildSongSelectList(last ? `user:${last.id}` : undefined);
  if (last) {
    songSelectEl.value = `user:${last.id}`;
    applyUserSong(last.id);
  }
  chordChartUiBridge?.closeImportDialog();
  setStatus(t("status.imported", { count: added }));
}

function saveCurrentToLibrary() {
  const v = songSelectEl?.value || "";
  if (v.startsWith("user:")) {
    const id = v.slice(5);
    const s = userSongs.find((x) => x.id === id);
    if (!s) return;
    Object.assign(s, snapshotCurrentForLibrary());
    saveUserLibrary();
    setStatus(t("status.saved", { title: s.title }));
    return;
  }
  pendingSongTitleDialog = "save-as";
  chordChartUiBridge?.openSongTitleDialog?.("save-as");
}

function newSongInLibrary() {
  pendingSongTitleDialog = "new";
  chordChartUiBridge?.openSongTitleDialog?.("new");
}

export function commitSongTitleDialogFromDom() {
  const mode = pendingSongTitleDialog;
  if (!mode) return;
  const titleEl = document.getElementById(
    "song-title-dialog-title",
  ) as HTMLInputElement | null;
  const composerEl = document.getElementById(
    "song-title-dialog-composer",
  ) as HTMLInputElement | null;
  const title = titleEl?.value?.trim() ?? "";
  if (!title) {
    setStatus(t("status.enterTitle"), true);
    return;
  }
  const composer = (composerEl?.value ?? "").trim() || "Unknown";
  pendingSongTitleDialog = null;
  chordChartUiBridge?.closeSongTitleDialog?.();

  const snap = snapshotCurrentForLibrary();
  const ns = {
    id: newSongId(),
    title,
    composer,
    ...snap,
  };
  userSongs.push(ns);
  saveUserLibrary();
  rebuildSongSelectList(`user:${ns.id}`);
  if (songSelectEl) songSelectEl.value = `user:${ns.id}`;
  updateSongActionState();
  if (mode === "new") {
    setStatus(t("status.created", { title: ns.title }));
  } else {
    setStatus(t("status.savedNew", { title: ns.title }));
  }
}

function deleteCurrentUserSong() {
  const v = songSelectEl?.value || "";
  if (!v.startsWith("user:")) return;
  const id = v.slice(5);
  const s = userSongs.find((x) => x.id === id);
  if (!s) return;
  if (!confirm(t("confirm.deleteSong", { title: s.title }))) return;
  const ix = userSongs.findIndex((x) => x.id === id);
  userSongs.splice(ix, 1);
  saveUserLibrary();
  rebuildSongSelectList();
  const next = defaultSongList.length
    ? `builtin:0`
    : userSongs[0]
      ? `user:${userSongs[0].id}`
      : "";
  if (next) {
    songSelectEl.value = next;
    if (next.startsWith("builtin:")) applyBuiltInSong(Number(next.slice(8)));
    else applyUserSong(next.slice(5));
  } else {
    songSelectEl.value = "";
  }
  updateSongActionState();
}

function buildExportRowForBuiltin(i) {
  const s = defaultSongList[i];
  if (!s) return null;
  return {
    title: s.title,
    composer: s.composer,
    style: s.style,
    key: s.key,
    transpose: s.transpose || "n",
    music: s.music,
  };
}

function buildExportRowForUser(id) {
  const s = userSongs.find((x) => x.id === id);
  if (!s) return null;
  const sk = s.styleKey || styleSelEl.value;
  const ts = s.timeSig || "4/4";
  const bc = getBeatCount(sk, ts);
  const music =
    s.measures?.length > 0
      ? appMeasuresToIRealMusic(s.measures, ts, bc)
      : s.music || appMeasuresToIRealMusic([], ts, bc);
  return {
    title: s.title,
    composer: s.composer,
    style: s.styleLabel,
    key: s.iRealKey,
    transpose: s.transpose || "n",
    music,
  };
}

function applyExportSongListFilter() {
  const input = document.getElementById("export-song-search");
  const box = document.getElementById("export-song-checkboxes");
  if (!input || !box || !(input instanceof HTMLInputElement)) return;
  const q = input.value.trim().toLowerCase();
  const children = Array.from(box.children);
  let i = 0;
  while (i < children.length) {
    const el = children[i];
    if (el instanceof HTMLElement && el.classList.contains("export-group")) {
      const groupEl = el;
      i++;
      let anyVisible = false;
      while (i < children.length) {
        const next = children[i];
        if (
          next instanceof HTMLElement &&
          next.classList.contains("export-group")
        ) {
          break;
        }
        if (next instanceof HTMLLabelElement) {
          const text = (next.textContent ?? "").toLowerCase();
          const show = !q || text.includes(q);
          next.classList.toggle("hidden", !show);
          if (show) anyVisible = true;
        }
        i++;
      }
      groupEl.classList.toggle("hidden", !anyVisible);
    } else {
      i++;
    }
  }
}

function attachExportSongSearchListenerOnce() {
  if (exportSongSearchListenerAttached) return;
  exportSongSearchListenerAttached = true;
  document.addEventListener(
    "input",
    (e) => {
      const target = e.target;
      if (
        target instanceof HTMLInputElement &&
        target.id === "export-song-search"
      ) {
        applyExportSongListFilter();
      }
    },
    true,
  );
}

function fillExportDialogDom() {
  attachExportSongSearchListenerOnce();
  const box = document.getElementById("export-song-checkboxes");
  const out = document.getElementById("export-url-output");
  if (!box) return false;
  if (out) out.value = "";
  const searchInput = document.getElementById("export-song-search");
  if (searchInput instanceof HTMLInputElement) searchInput.value = "";
  box.innerHTML = "";
  if (defaultSongList.length) {
    const g = document.createElement("div");
    g.className = "export-group";
    g.textContent = t("songSelect.bundle");
    box.appendChild(g);
    defaultSongList.forEach((s, i) => {
      const lab = document.createElement("label");
      const safe = escapeHtml(s.title);
      lab.innerHTML = `<input type="checkbox" class="export-cb" value="builtin:${i}" /> <span>${safe}</span>`;
      box.appendChild(lab);
    });
  }
  const g2 = document.createElement("div");
  g2.className = "export-group";
  g2.textContent = t("songSelect.myLibrary");
  box.appendChild(g2);
  userSongs.forEach((s) => {
    const lab = document.createElement("label");
    const safe = escapeHtml(s.title);
    lab.innerHTML = `<input type="checkbox" class="export-cb" value="user:${s.id}" /> <span>${safe}</span>`;
    box.appendChild(lab);
  });
  applyExportSongListFilter();
  return true;
}

function openExportDialog() {
  chordChartUiBridge?.openExportDialog();
}

/** Call after the export dialog is open in the DOM (scheduled from `onOpenChange` / the UI bridge). */
export function syncExportDialogCheckboxes(): boolean {
  return fillExportDialogDom();
}

function collectExportSelections() {
  const rows = [];
  document.querySelectorAll(".export-cb:checked").forEach((inp) => {
    const v = inp.value;
    if (v.startsWith("builtin:")) {
      const row = buildExportRowForBuiltin(Number(v.slice(8)));
      if (row) rows.push(row);
    } else if (v.startsWith("user:")) {
      const row = buildExportRowForUser(v.slice(5));
      if (row) rows.push(row);
    }
  });
  return rows;
}

function generateExportUrl() {
  const rows = collectExportSelections();
  const ta = document.getElementById("export-url-output");
  if (!ta) return;
  if (!rows.length) {
    ta.value = "";
    setStatus(t("status.exportNeedSong"), true);
    return;
  }
  ta.value = buildIRealbookUrl(rows);
  setStatus(t("status.exportDone", { count: rows.length }));
}

async function copyExportUrl() {
  const ta = document.getElementById("export-url-output");
  if (!ta?.value) {
    setStatus(t("status.generateUrlFirst"), true);
    return;
  }
  try {
    await navigator.clipboard.writeText(ta.value);
    setStatus(t("status.urlCopied"));
    toast.success(t("status.urlCopied"));
  } catch {
    ta.select();
    setStatus(t("status.copyBlocked"));
    toast.error(t("status.copyBlocked"));
  }
}

function populateSelects() {
  if (!timeSigEl || !keySigEl || !styleSelEl) return;
  const loc = getLocaleSnapshot();
  timeSigEl.innerHTML = "";
  for (const ts of TIME_SIGNATURES) {
    const o = document.createElement("option");
    o.value = ts;
    o.textContent = localizeDigitRunsInString(ts, loc);
    timeSigEl.appendChild(o);
  }
  timeSigEl.value = "4/4";

  keySigEl.innerHTML = "";
  for (const k of KEYS) {
    const o = document.createElement("option");
    o.value = k;
    o.textContent = k.endsWith("-")
      ? t("keyLabel.minor", { key: k.slice(0, -1) })
      : t("keyLabel.major", { key: k });
    keySigEl.appendChild(o);
  }
  keySigEl.value = "C";

  styleSelEl.innerHTML = "";
  if (drumManifest?.styleKeys) {
    for (const sk of drumManifest.styleKeys) {
      const o = document.createElement("option");
      o.value = sk;
      o.textContent = localizeDigitRunsInString(styleKeyToLabel(sk), loc);
      styleSelEl.appendChild(o);
    }
    const gy = drumManifest.styleKeys.find((k) => k.includes("gypsy"));
    if (gy) styleSelEl.value = gy;
  }
  normalizeAllMeasuresSlots(styleSelEl.value, timeSigEl.value);
}

/**
 * Update measure numbers, chord slot aria-labels, chip titles, delete button title — without
 * `renderMeasures()` so we do not wipe imperative cells / pause highlight on locale change.
 */
function refreshMeasureGridLabelsForLocale() {
  if (!measuresEl || !styleSelEl || !timeSigEl) return;
  const loc = getLocaleSnapshot();
  const beatCount = getBeatCount(styleSelEl.value, timeSigEl.value);
  for (const cell of measuresEl.querySelectorAll(".measure-cell")) {
    const i = Number(cell.dataset.index);
    if (!Number.isFinite(i) || i < 0 || i >= measures.length) continue;
    const numEl = cell.querySelector(".measure-num");
    if (numEl) numEl.textContent = formatNumberForUi(i + 1, loc);
    for (let b = 0; b < beatCount; b++) {
      const inp = cell.querySelector(`#m${i}-b${b}`);
      if (inp)
        inp.setAttribute(
          "aria-label",
          t("measures.chordSlotAria", { measure: i + 1, beat: b + 1 }),
        );
    }
    const del = cell.querySelector("button.del-measure");
    if (del) del.title = t("measures.deleteMeasureTitle");
    for (const btn of cell.querySelectorAll("button.sym-chip")) {
      const sid = btn.dataset.symbolId;
      if (!sid) continue;
      const def = SYMBOL_BY_ID.get(sid);
      btn.title = t("measures.removeSymbolChip", {
        label: def ? symbolLabelForId(sid) : sid,
      });
    }
  }
}

/** Keep React transport button text aligned with chart-app playback state after `t` changes. */
function syncReactPlaybackButtonLabelForLocale() {
  let label = t("transport.play");
  if (playChartInFlight || resumePlayChartInFlight) {
    label = t("transport.loading");
  } else if (playing && activeBackingSource && !playbackPaused) {
    label = t("transport.pause");
  } else if (playbackPaused) {
    label = t("transport.play");
  }
  applyToolbarDisabledPatch({ playChartButtonText: label });
}

/** Update native `<select>` labels when UI language changes (preserve values). */
function refreshImperativeSelectLabelsForLocale() {
  const loc = getLocaleSnapshot();
  if (timeSigEl) {
    for (let i = 0; i < timeSigEl.options.length; i++) {
      const o = timeSigEl.options[i];
      o.textContent = localizeDigitRunsInString(o.value, loc);
    }
  }
  if (keySigEl) {
    for (let i = 0; i < keySigEl.options.length; i++) {
      const o = keySigEl.options[i];
      const k = o.value;
      o.textContent = k.endsWith("-")
        ? t("keyLabel.minor", { key: k.slice(0, -1) })
        : t("keyLabel.major", { key: k });
    }
  }
  if (styleSelEl) {
    for (let i = 0; i < styleSelEl.options.length; i++) {
      const o = styleSelEl.options[i];
      o.textContent = localizeDigitRunsInString(styleKeyToLabel(o.value), loc);
    }
  }
  if (chordInstrumentEl) {
    for (const o of chordInstrumentEl.options) {
      const opt = CHORD_INSTRUMENT_OPTIONS.find((x) => x.value === o.value);
      if (opt) o.textContent = localizeDigitRunsInString(opt.label, loc);
    }
  }
  if (bassInstrumentEl) {
    for (const o of bassInstrumentEl.options) {
      const opt = BASS_INSTRUMENT_OPTIONS.find((x) => x.value === o.value);
      if (opt) o.textContent = localizeDigitRunsInString(opt.label, loc);
    }
  }
  if (songSelectEl) rebuildSongSelectList(songSelectEl.value);
  updateChartHead();
  updateMixReadouts();
  refreshMeasureGridLabelsForLocale();
  syncMeasureEditingDisabled();
  if (playbackPaused) syncPausedPlaybackHighlightToDom();
  updateDrumWarning();
  syncReactPlaybackButtonLabelForLocale();
}

function syncMeasureEditingDisabled() {
  if (!measuresEl) return;
  const d = chartPlaybackUiLocked;
  for (const el of measuresEl.querySelectorAll("input.chord-field-beat")) {
    el.disabled = d;
  }
  for (const el of measuresEl.querySelectorAll("button.sym-chip")) {
    el.disabled = d;
  }
  for (const el of measuresEl.querySelectorAll(".measure-tools select")) {
    el.disabled = d;
  }
  for (const el of measuresEl.querySelectorAll("button.del-measure")) {
    el.disabled = d;
  }
}

function setPlayChartButtonLoading(loading) {
  if (loading) {
    applyToolbarDisabledPatch({
      playChart: true,
      playChartButtonText: t("transport.loading"),
    });
    return;
  }
  applyToolbarDisabledPatch({
    playChart: false,
    playChartButtonText: t("transport.pause"),
  });
}

/** Call when the client root unmounts so a remount can attach listeners again. */
export function resetChordChartAppListeners(): void {
  chordChartListenersAttached = false;
  if (sf2LocaleChangeListener) {
    window.removeEventListener("sf2-locale-change", sf2LocaleChangeListener);
    sf2LocaleChangeListener = null;
  }
}

function bindChordChartDomRefs(): boolean {
  measuresSectionEl = document.getElementById("measures");
  const grid = document.getElementById("measuresGrid");
  measuresEl = grid instanceof HTMLElement ? grid : measuresSectionEl;
  metronomeCountInEl = document.getElementById("metronomeCountIn");
  metronomeDotsEl = document.getElementById("metronomeDots");
  chartHead = document.getElementById("chartHead");
  statusEl = document.getElementById("status");
  statusRailEl = document.getElementById("status-rail");
  loadingBanner = document.getElementById("loading-banner");
  playChartBtn = document.getElementById(
    "playChart",
  ) as HTMLButtonElement | null;
  stopChartBtn = document.getElementById(
    "stopChart",
  ) as HTMLButtonElement | null;
  playChartBtnMobile = document.getElementById(
    "playChartMobile",
  ) as HTMLButtonElement | null;
  stopChartBtnMobile = document.getElementById(
    "stopChartMobile",
  ) as HTMLButtonElement | null;
  addMeasureBtn = document.getElementById(
    "addMeasure",
  ) as HTMLButtonElement | null;
  tempoEl = document.getElementById("tempo") as HTMLInputElement | null;
  timeSigEl = document.getElementById("timeSig") as HTMLSelectElement | null;
  keySigEl = document.getElementById("keySig") as HTMLSelectElement | null;
  styleSelEl = document.getElementById("styleSel") as HTMLSelectElement | null;
  songSelectEl = document.getElementById(
    "songSelect",
  ) as HTMLSelectElement | null;
  songRepeatsEl = document.getElementById(
    "songRepeats",
  ) as HTMLInputElement | null;
  drumWarnEl = document.getElementById("drumWarn");
  chordVolEl = document.getElementById("chordVol") as HTMLInputElement | null;
  drumVolEl = document.getElementById("drumVol") as HTMLInputElement | null;
  chordLenEl = document.getElementById("chordLen") as HTMLInputElement | null;
  chordVolOutEl = document.getElementById("chordVolOut");
  drumVolOutEl = document.getElementById("drumVolOut");
  chordLenOutEl = document.getElementById("chordLenOut");
  bassVolEl = document.getElementById("bassVol") as HTMLInputElement | null;
  bassVolOutEl = document.getElementById("bassVolOut");
  bassLenEl = document.getElementById("bassLen") as HTMLInputElement | null;
  bassLenOutEl = document.getElementById("bassLenOut");
  embellishOnEl = document.getElementById(
    "embellishOn",
  ) as HTMLInputElement | null;
  chordInstrumentEl = document.getElementById(
    "chordInstrument",
  ) as HTMLSelectElement | null;
  bassInstrumentEl = document.getElementById(
    "bassInstrument",
  ) as HTMLSelectElement | null;
  btnDeleteSong = document.getElementById(
    "btnDeleteSong",
  ) as HTMLButtonElement | null;
  btnNewSong = document.getElementById(
    "btnNewSong",
  ) as HTMLButtonElement | null;
  btnSaveSong = document.getElementById(
    "btnSaveSong",
  ) as HTMLButtonElement | null;
  btnImportIreal = document.getElementById(
    "btnImportIreal",
  ) as HTMLButtonElement | null;
  btnExportIreal = document.getElementById(
    "btnExportIreal",
  ) as HTMLButtonElement | null;
  btnExportMp3 = document.getElementById(
    "btnExportMp3",
  ) as HTMLButtonElement | null;

  return !!(
    measuresSectionEl &&
    measuresEl &&
    playChartBtn &&
    stopChartBtn &&
    addMeasureBtn &&
    tempoEl &&
    songSelectEl
  );
}

/**
 * Re-query DOM nodes and re-apply prefs + chart render after layout/React remounts.
 */
export function refreshChordChartDom(): void {
  bindChordChartDomRefs();
  syncStatusElements();
  if (!measuresEl || !playChartBtn || !stopChartBtn || !addMeasureBtn) return;

  populateInstrumentSelects();
  loadMixPrefsFromStorage();
  applyMixFromControls();
  populateSelects();
  updateChartHead();
  renderMeasures();
  updateSongActionState();
  updateDrumWarning();
  syncMeasureEditingDisabled();
  updateMixReadouts();
}

function clearPlaybackTimeouts() {
  for (const t of playTimeouts) clearTimeout(t);
  playTimeouts = [];
}

/** Dev-only: filter DevTools console by `[sf2:pause]` (also set `window.SF2_PAUSE_DEBUG = true` to force logs in prod builds). */
function dbgPause(...args: unknown[]) {
  if (process.env.NODE_ENV === "production") {
    if (
      typeof window === "undefined" ||
      (window as Window & { SF2_PAUSE_DEBUG?: boolean }).SF2_PAUSE_DEBUG !==
        true
    ) {
      return;
    }
  }
  console.log("[sf2:pause]", ...args);
}

function getMeasuresGridRoot(): HTMLElement | null {
  if (measuresEl?.isConnected) return measuresEl;
  const grid = document.getElementById("measuresGrid");
  if (grid instanceof HTMLElement) {
    measuresEl = grid;
    return grid;
  }
  const section = document.getElementById("measures");
  if (section instanceof HTMLElement) {
    measuresEl = section;
    return section;
  }
  return null;
}

/** React calls these so `measuresEl` / `measuresSectionEl` stay on connected nodes. */
export function registerMeasuresSectionEl(el: HTMLElement | null): void {
  measuresSectionEl = el;
}

export function registerMeasuresGridEl(el: HTMLElement | null): void {
  if (el === null) {
    dbgPause("registerMeasuresGridEl detached (ref → null)");
  }
  measuresEl = el;
}

/**
 * If React dropped imperative nodes from `#measuresGrid`, rebuild the sheet.
 * Must run while paused too: toolbar state updates re-render the shell and React clears
 * foreign children of the self-closing `#measuresGrid` div.
 */
export function repopulateMeasuresGridIfCleared(): void {
  const root = getMeasuresGridRoot();
  if (!root || measures.length === 0) {
    dbgPause("repopulate skip", {
      reason: !root ? "no root" : "measures.length===0",
      measuresLen: measures.length,
    });
    return;
  }
  const nCells = root.querySelectorAll(".measure-cell").length;
  if (nCells > 0) return;
  dbgPause("repopulate → renderMeasures()", {
    playbackPaused,
    pausedPlaybackMeasureIndex,
  });
  renderMeasures();
}

function getCurrentBufferPlaybackSec() {
  if (!audioCtx || !liveRenderedBuffer) return bufferPlayOffsetSec;
  if (!activeBackingSource) return bufferPlayOffsetSec;
  const raw =
    bufferPlayOffsetSec + (audioCtx.currentTime - bufferPlayStartAtAudio);
  const dur = liveRenderedBuffer.duration;
  return Math.min(Math.max(0, raw), Math.max(0, dur - 0.001));
}

/** True when the rendered backing buffer is connected to the destination (even if `playing` was cleared out of sync). */
function isLiveBackingOutputActive(): boolean {
  return (
    activeBackingSource != null &&
    liveRenderedBuffer != null &&
    livePlaybackPlan != null &&
    audioCtx != null
  );
}

function updateMeasuresSeekableClass() {
  const section =
    measuresSectionEl?.isConnected === true
      ? measuresSectionEl
      : document.getElementById("measures");
  if (!section) return;
  const on =
    !!playing && !!activeBackingSource && !!livePlaybackPlan && !playbackPaused;
  section.classList.toggle("measures-live-seekable", on);
  section.classList.toggle(
    "measures-playback-paused",
    playbackPaused && pausedPlaybackMeasureIndex != null,
  );
}

/**
 * Bar in the backing timeline that contains `bufferSec`, and its chart measure index.
 * Uses the same barHighlights row that playback highlighting uses so resume matches the last playing measure.
 */
function pauseResumeAnchorFromBufferTime(plan, bufferSec) {
  if (!plan?.barHighlights?.length) {
    return { barStartSec: Math.max(0, bufferSec), measureIndex: 0 };
  }
  const eps = 0.05;
  let best: (typeof plan.barHighlights)[0] | null = null;
  for (const h of plan.barHighlights) {
    if (h.tSec <= bufferSec + eps && (!best || h.tSec > best.tSec)) best = h;
  }
  if (!best) {
    return {
      barStartSec: Math.max(0, bufferSec),
      measureIndex: initialMeasureIndexForBuffer(plan, bufferSec),
    };
  }
  return {
    barStartSec: Math.max(0, best.tSec),
    measureIndex: best.measureIndex,
  };
}

function findBufferSeekOffsetForMeasure(plan, measureIndex, currentBufSec) {
  const matches = plan.barHighlights.filter(
    (h) => h.measureIndex === measureIndex,
  );
  if (!matches.length) return null;
  const eps = 0.04;
  const ahead = matches.filter((h) => h.tSec >= currentBufSec - eps);
  if (ahead.length) return ahead[0].tSec;
  return matches[0].tSec;
}

/** Scrollport for the chart (`#chartMainScroll` = `.chart-wrap`, not `<main>`). */
function getChartScrollContainer() {
  const byId = document.getElementById("chartMainScroll");
  if (byId instanceof HTMLElement) return byId;
  if (measuresEl?.parentElement instanceof HTMLElement) {
    let n = measuresEl.parentElement;
    while (n && n !== document.body) {
      const st = getComputedStyle(n);
      const oy = st.overflowY;
      if (
        (oy === "auto" || oy === "scroll" || oy === "overlay") &&
        n instanceof HTMLElement
      ) {
        return n;
      }
      n = n.parentElement;
    }
  }
  return null;
}

function prefersSmoothScroll() {
  return (
    typeof window !== "undefined" &&
    !window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches
  );
}

/** Run after DOM/layout updates (e.g. `.playing` outline). */
function afterLayout(callback) {
  requestAnimationFrame(() => {
    requestAnimationFrame(callback);
  });
}

/** First measure index whose bar starts at or after `fromBufSec` in the plan. */
function initialMeasureIndexForBuffer(plan, fromBufSec) {
  if (!plan?.barHighlights?.length) return 0;
  const eps = 0.02;
  const upcoming = plan.barHighlights.filter((h) => h.tSec + eps >= fromBufSec);
  if (upcoming.length) return upcoming[0].measureIndex;
  return plan.barHighlights[plan.barHighlights.length - 1].measureIndex;
}

/**
 * Re-apply `.measure-cell.playing` after React commits. Measure cells live under `#measuresGrid`
 * so React does not clear them when reconciling the outer `#measures` section.
 */
export function syncPausedPlaybackHighlightToDom(): void {
  if (!playbackPaused) return;
  if (pausedPlaybackMeasureIndex == null) {
    dbgPause("sync skip: pausedPlaybackMeasureIndex is null/undefined", {
      pausedPlaybackMeasureIndex,
    });
    return;
  }
  if (!Number.isFinite(pausedPlaybackMeasureIndex)) {
    dbgPause("sync skip: index not finite", { pausedPlaybackMeasureIndex });
    return;
  }
  const root = getMeasuresGridRoot();
  if (!root) {
    dbgPause("sync skip: no root from getMeasuresGridRoot");
    return;
  }
  /** Avoid `renderMeasures()` here: it unmounts nested `createRoot`s and must not run during React commit. */
  const anyCell = root.querySelector(".measure-cell");
  if (!anyCell) {
    dbgPause("sync skip: no .measure-cell under root", {
      rootTag: root.tagName,
      rootId: root.id,
      rootChildElementCount: root.childElementCount,
    });
    return;
  }
  const cell = root.querySelector(
    `.measure-cell[data-index="${pausedPlaybackMeasureIndex}"]`,
  );
  /** Never strip `.playing` unless we can re-apply — otherwise pause leaves no highlight. */
  if (!cell) {
    const sample = [...root.querySelectorAll(".measure-cell")]
      .slice(0, 8)
      .map((el) => el.getAttribute("data-index"));
    dbgPause("sync skip: no cell for data-index", {
      pausedPlaybackMeasureIndex,
      sampleDataIndices: sample,
      totalCells: root.querySelectorAll(".measure-cell").length,
    });
    return;
  }
  const beforePlaying = root.querySelectorAll(".measure-cell.playing").length;
  for (const el of root.querySelectorAll(".measure-cell.playing")) {
    el.classList.remove("playing");
  }
  cell.classList.add("playing");
  dbgPause("sync applied .playing", {
    pausedPlaybackMeasureIndex,
    beforePlaying,
    cellDataIndex: cell.getAttribute("data-index"),
  });
}

function scrollToPlaybackMeasureByIndex(measureIndex) {
  const grid = getMeasuresGridRoot();
  const cell = grid?.querySelector(
    `.measure-cell[data-index="${measureIndex}"]`,
  );
  if (cell) scrollPlaybackMeasureRowIntoView(cell);
}

const SCROLL_ROW_VISIBILITY_PAD_PX = 4;
/** Shorter scrollports: scroll when the **current** row is not fully visible. */
const SCROLL_SMALL_VIEWPORT_HEIGHT_PX = 520;

function rowFullyVisibleInScrollport(
  container: HTMLElement,
  rowCells: HTMLElement[],
): boolean {
  if (!rowCells.length) return true;
  const cr = container.getBoundingClientRect();
  let top = Infinity;
  let bottom = -Infinity;
  for (const c of rowCells) {
    const er = c.getBoundingClientRect();
    top = Math.min(top, er.top);
    bottom = Math.max(bottom, er.bottom);
  }
  const pad = SCROLL_ROW_VISIBILITY_PAD_PX;
  return top >= cr.top - pad && bottom <= cr.bottom + pad;
}

/**
 * Auto-scroll during playback: tall scrollports only move when the **next** grid row is not
 * fully visible; short scrollports move when the **current** playing row is not fully visible.
 */
function scrollPlaybackMeasureRowIntoView(playingCell) {
  const grid = getMeasuresGridRoot();
  if (!grid || !playingCell || !grid.contains(playingCell)) return;
  afterLayout(() => {
    const container = getChartScrollContainer();
    const smooth = prefersSmoothScroll();
    const behavior = smooth ? "smooth" : "auto";

    const cells = [...grid.querySelectorAll(".measure-cell")];
    if (!cells.length) return;

    const EPS = 6;
    const rowY = playingCell.offsetTop;
    const rowCells = cells.filter((c) => Math.abs(c.offsetTop - rowY) < EPS);
    if (!rowCells.length) return;

    const anchor = rowCells[0];

    if (!container || container.clientHeight < 8) {
      anchor.scrollIntoView({ behavior, block: "nearest", inline: "nearest" });
      return;
    }

    const vh = container.clientHeight;
    const pad = 12;

    const uniqTops = [...new Set(cells.map((c) => c.offsetTop))].sort(
      (a, b) => a - b,
    );
    const nextTop = uniqTops.find((t) => t > rowY + EPS);
    const nextRowCells =
      nextTop !== undefined
        ? cells.filter((c) => Math.abs(c.offsetTop - nextTop) < EPS)
        : [];

    const smallViewport = vh < SCROLL_SMALL_VIEWPORT_HEIGHT_PX;

    if (smallViewport) {
      if (rowFullyVisibleInScrollport(container, rowCells)) return;
      anchor.scrollIntoView({ behavior, block: "nearest", inline: "nearest" });
      return;
    }

    if (nextRowCells.length) {
      if (rowFullyVisibleInScrollport(container, nextRowCells)) return;
    } else {
      if (rowFullyVisibleInScrollport(container, rowCells)) return;
    }

    const topInScroll = (el: HTMLElement) => {
      const cr = container.getBoundingClientRect();
      const er = el.getBoundingClientRect();
      return er.top - cr.top + container.scrollTop;
    };
    const bottomInScroll = (el: HTMLElement) => {
      const cr = container.getBoundingClientRect();
      const er = el.getBoundingClientRect();
      return er.bottom - cr.top + container.scrollTop;
    };

    const rowTopV = Math.min(...rowCells.map((c) => topInScroll(c)));
    const rowBottomV = Math.max(...rowCells.map((c) => bottomInScroll(c)));

    let regionBottomV = rowBottomV;
    if (nextRowCells.length) {
      const nextBottomV = Math.max(
        ...nextRowCells.map((c) => bottomInScroll(c)),
      );
      const span = nextBottomV - rowTopV + 2 * pad;
      if (span <= vh) {
        regionBottomV = nextBottomV;
      }
    }

    const wantTop = rowTopV - pad;
    const wantBottom = regionBottomV + pad;
    const maxScroll = Math.max(0, container.scrollHeight - vh);

    let target = wantTop;
    if (wantBottom - wantTop <= vh) {
      target = wantTop;
      if (target + vh < wantBottom) {
        target = wantBottom - vh;
      }
    } else {
      target = wantTop;
    }
    target = Math.max(0, Math.min(target, maxScroll));

    container.scrollTo({ top: target, behavior });
  });
}

function scheduleBarHighlightsFromBufferTime(plan, playAtAudio, fromBufSec) {
  for (const h of plan.barHighlights) {
    if (h.tSec + 0.001 < fromBufSec) continue;
    const tAudio = playAtAudio + (h.tSec - fromBufSec);
    playTimeouts.push(
      scheduleAtAudioTime(tAudio, () => {
        if (!playing) return;
        const grid = getMeasuresGridRoot();
        if (!grid) return;
        for (const el of grid.querySelectorAll(".measure-cell.playing")) {
          el.classList.remove("playing");
        }
        const cell = grid.querySelector(
          `.measure-cell[data-index="${h.measureIndex}"]`,
        );
        if (cell) {
          cell.classList.add("playing");
          scrollPlaybackMeasureRowIntoView(cell);
        }
      }),
    );
  }
}

function pausePlayback() {
  if (playbackPaused) return;
  if (!playing && !isLiveBackingOutputActive()) return;

  let resumeOff = 0;
  if (activeBackingSource && audioCtx) {
    resumeOff = getCurrentBufferPlaybackSec();
  } else {
    resumeOff = bufferPlayOffsetSec;
  }
  let pausedMeasure: number | null = null;
  if (livePlaybackPlan) {
    const bufferSecUsed = resumeOff;
    const anchor = pauseResumeAnchorFromBufferTime(
      livePlaybackPlan,
      bufferSecUsed,
    );
    dbgPause("pause anchor", {
      bufferSecUsed,
      barStartSec: anchor.barStartSec,
      measureIndex: anchor.measureIndex,
      highlights: livePlaybackPlan.barHighlights?.length ?? 0,
    });
    resumeOff = anchor.barStartSec;
    pausedMeasure = anchor.measureIndex;
  }

  playing = false;
  clearPlaybackTimeouts();
  stopMetronomeCountInAudio();
  hideMetronomeCountInUi();

  if (activeBackingSource) {
    try {
      activeBackingSource.stop(0);
    } catch (_) {}
    try {
      activeBackingSource.disconnect();
    } catch (_) {}
    activeBackingSource = null;
  }

  bufferPlayOffsetSec = resumeOff;
  playbackPaused = true;
  pausedPlaybackMeasureIndex =
    livePlaybackPlan != null && pausedMeasure != null ? pausedMeasure : null;
  dbgPause("pause state after stop", {
    bufferPlayOffsetSec: resumeOff,
    pausedMeasure,
    pausedPlaybackMeasureIndex,
    hasPlan: livePlaybackPlan != null,
    note:
      pausedMeasure === 0 ? "measureIndex 0 is valid (first bar)" : undefined,
  });
  applyToolbarDisabledPatch({
    playChart: false,
    playChartButtonText: t("transport.play"),
  });
  updateMeasuresSeekableClass();
  setStatus(t("status.paused"));
  syncPausedPlaybackHighlightToDom();
  if (pausedPlaybackMeasureIndex != null) {
    scrollToPlaybackMeasureByIndex(pausedPlaybackMeasureIndex);
  }
}

function seekPlaybackToMeasure(measureIndex) {
  if (
    !playing ||
    !activeBackingSource ||
    !livePlaybackPlan ||
    !liveRenderedBuffer ||
    !audioCtx
  )
    return;
  const current = getCurrentBufferPlaybackSec();
  const target = findBufferSeekOffsetForMeasure(
    livePlaybackPlan,
    measureIndex,
    current,
  );
  if (target == null) return;

  clearPlaybackTimeouts();
  const prevSrc = activeBackingSource;
  activeBackingSource = null;
  if (prevSrc) {
    try {
      prevSrc.onended = null;
    } catch (_) {}
    try {
      prevSrc.stop(0);
    } catch (_) {}
    try {
      prevSrc.disconnect();
    } catch (_) {}
  }

  const playAt = audioCtx.currentTime + 0.02;
  bufferPlayStartAtAudio = playAt;
  bufferPlayOffsetSec = target;

  const src = audioCtx.createBufferSource();
  src.buffer = liveRenderedBuffer;
  src.connect(audioCtx.destination);
  activeBackingSource = src;
  src.onended = () => {
    if (!playing) return;
    stopPlayback();
    setStatus(
      (livePlaybackPlan?.warnOnce ? `${livePlaybackPlan.warnOnce}\n` : "") +
        t("status.finished", {
          bars: livePlaybackPlan?.totalBars ?? 0,
        }),
    );
  };

  scheduleBarHighlightsFromBufferTime(livePlaybackPlan, playAt, target);

  try {
    src.start(playAt, target);
  } catch (e) {
    stopPlayback();
    setStatus(String(e.message || e), true);
    return;
  }

  const grid = getMeasuresGridRoot();
  if (grid) {
    for (const el of grid.querySelectorAll(".measure-cell.playing")) {
      el.classList.remove("playing");
    }
    const cell = grid.querySelector(
      `.measure-cell[data-index="${measureIndex}"]`,
    );
    if (cell) {
      cell.classList.add("playing");
      scrollPlaybackMeasureRowIntoView(cell);
    }
  }

  updateMeasuresSeekableClass();
  setStatus(t("status.playing"));
}

function clearLivePlaybackCaches() {
  livePlaybackPlan = null;
  liveRenderedBuffer = null;
  livePlaybackDrumGain = 0;
  livePlaybackStyleKey = "";
  livePlaybackTimeSig = "";
  livePlaybackTempo = 120;
  bufferPlayOffsetSec = 0;
  bufferPlayStartAtAudio = 0;
  playbackPaused = false;
  pausedPlaybackMeasureIndex = null;
}

function setChartPlaybackUiLocked(locked) {
  chartPlaybackUiLocked = locked;
  const d = locked;
  const toolbarEls: (HTMLElement | null)[] = [
    tempoEl,
    timeSigEl,
    keySigEl,
    styleSelEl,
    songSelectEl,
    songRepeatsEl,
    chordVolEl,
    drumVolEl,
    bassVolEl,
    chordInstrumentEl,
    bassInstrumentEl,
    bassLenEl,
    chordLenEl,
    embellishOnEl,
    addMeasureBtn,
    btnNewSong,
    btnSaveSong,
    btnImportIreal,
    btnExportIreal,
    btnExportMp3,
  ];
  for (const el of toolbarEls) {
    if (el) el.disabled = d;
  }
  if (btnDeleteSong) {
    if (d) applyToolbarDisabledPatch({ deleteSong: true });
    else updateSongActionState();
  }
  applyToolbarDisabledPatch({ exportMp3: d });
  syncMeasureEditingDisabled();
}

function stopPlayback() {
  playing = false;
  clearLivePlaybackCaches();
  clearPlaybackTimeouts();
  stopMetronomeCountInAudio();
  hideMetronomeCountInUi();
  if (activeBackingSource) {
    try {
      activeBackingSource.stop(0);
    } catch (_) {}
    try {
      activeBackingSource.disconnect();
    } catch (_) {}
    activeBackingSource = null;
  }
  for (const n of activeDrumNodes) {
    try {
      n.stop(0);
    } catch (_) {}
  }
  activeDrumNodes = [];
  if (synthWorkletNode) {
    try {
      synthWorkletNode.port.postMessage({ type: "stop", force: true });
    } catch (_) {}
  }
  if (synth) {
    synth.midiChannels[0].stopAllNotes(true);
    if (synth.midiChannels[BASS_LINE_CHANNEL]) {
      synth.midiChannels[BASS_LINE_CHANNEL].stopAllNotes(true);
    }
  }
  setChartPlaybackUiLocked(false);
  applyToolbarDisabledPatch({
    playChart: false,
    stopChart: true,
    playChartButtonText: t("transport.play"),
  });
  updateMeasuresSeekableClass();
  const grid = getMeasuresGridRoot();
  if (grid) {
    for (const el of grid.querySelectorAll(".measure-cell.playing")) {
      el.classList.remove("playing");
    }
  }
}

function currentSongTitleForExport() {
  const v = songSelectEl?.value || "";
  if (v.startsWith("builtin:")) {
    const i = Number(v.slice(8));
    const s = defaultSongList[i];
    return (
      (s?.title && String(s.title).trim()) || t("measures.defaultSongName")
    );
  }
  if (v.startsWith("user:")) {
    const s = userSongs.find((x) => x.id === v.slice(5));
    return (
      (s?.title && String(s.title).trim()) || t("measures.defaultSongName")
    );
  }
  return t("measures.customChart");
}

function sanitizeMp3FilenameBase(name) {
  const s = String(name || "chart")
    .replace(/[/\\?%*:|"<>]/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 96);
  return s || "chart";
}

function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function openExportMp3Dialog() {
  if (chartPlaybackUiLocked) return;
  if (!chordChartUiBridge) {
    void exportSongToMp3(false);
    return;
  }
  const chk = document.getElementById("exportMp3IncludeMetronome");
  if (chk) chk.checked = false;
  chordChartUiBridge.openExportMp3Dialog();
}

async function exportSongToMp3(includeMetronomePreRoll) {
  const exportBtn = btnExportMp3;
  if (chartPlaybackUiLocked) return;

  const styleKey = styleSelEl.value;
  const timeSig = timeSigEl.value;
  const tempo = Math.max(20, Math.min(400, Number(tempoEl.value) || 120));
  const repeats = Math.max(1, Math.min(32, Number(songRepeatsEl.value) || 1));
  const beatsPerBar = getBeatCount(styleKey, timeSig);

  try {
    await ensureAudioGraph();
  } catch (e) {
    setStatus(String(e.message || e), true);
    return;
  }

  setChartPlaybackUiLocked(true);
  if (exportBtn) exportBtn.textContent = t("exportMp3.working");

  const sustainPct =
    (clampNoteLenPct(inputFiniteNumber(chordLenEl, 80)) ?? 80) / 100;
  const chordGainLinear = Math.max(
    0,
    Math.min(1, (inputFiniteNumber(chordVolEl, 51) / 100) * CHORD_GAIN_MAX),
  );
  const drumGainLinear = Math.max(
    0,
    Math.min(1, (inputFiniteNumber(drumVolEl, 65) / 100) * DRUM_GAIN_MAX),
  );
  const bassGainLinear = Math.max(
    0,
    Math.min(1, (inputFiniteNumber(bassVolEl, 55) / 100) * BASS_LINE_GAIN_MAX),
  );
  const bassSustainPct =
    (clampNoteLenPct(inputFiniteNumber(bassLenEl, 45)) ?? 45) / 100;

  setStatus(t("status.renderingAudio"));

  let plan: BackingTrackPlan | null = null;
  try {
    plan = await buildBackingTrackPlan({
      measures,
      styleKey,
      timeSig,
      tempo,
      repeats,
      embellishOn: !!embellishOnEl?.checked,
      decodeCtx: audioCtx,
      sustainPct,
      bassVolumePct: Math.max(
        0,
        Math.min(100, inputFiniteNumber(bassVolEl, 55)),
      ),
      bassSustainPct,
      requirePlayingCheck: false,
    });
  } catch (e) {
    setChartPlaybackUiLocked(false);
    if (exportBtn) exportBtn.textContent = t("chartControls.exportMp3");
    setStatus(String(e.message || e), true);
    return;
  }

  if (!plan) {
    setChartPlaybackUiLocked(false);
    if (exportBtn) exportBtn.textContent = t("chartControls.exportMp3");
    setStatus(t("status.couldNotBuildTimeline"), true);
    return;
  }

  let rendered: AudioBuffer | undefined;
  try {
    rendered = await renderOfflineBackingBuffer(
      plan,
      chordGainLinear,
      drumGainLinear,
      bassGainLinear,
    );
    if (includeMetronomePreRoll) {
      rendered = await prependMetronomePrerollToBuffer(rendered, {
        decodeCtx: audioCtx,
        tempo,
        beatsPerBar,
        drumGainLinear,
      });
    }
  } catch (e) {
    setChartPlaybackUiLocked(false);
    if (exportBtn) exportBtn.textContent = t("chartControls.exportMp3");
    setStatus(
      t("status.renderFailed", { message: String(e.message || e) }),
      true,
    );
    return;
  }

  setStatus(t("status.encodingMp3"));
  let blob: Blob | undefined;
  try {
    blob = audioBufferToMp3Blob(rendered, 192);
  } catch (e) {
    setChartPlaybackUiLocked(false);
    if (exportBtn) exportBtn.textContent = t("chartControls.exportMp3");
    setStatus(String(e.message || e), true);
    return;
  }

  const base = sanitizeMp3FilenameBase(currentSongTitleForExport());
  triggerBlobDownload(blob, `${base}.mp3`);

  setChartPlaybackUiLocked(false);
  if (exportBtn) exportBtn.textContent = t("chartControls.exportMp3");
  const tail = plan.warnOnce ? `${plan.warnOnce}\n` : "";
  const pre = includeMetronomePreRoll ? t("exportMp3.countInIncluded") : "";
  setStatus(
    `${tail}${pre}${t("status.mp3SavedLine", {
      filename: `${base}.mp3`,
      bars: plan.totalBars,
      repeats,
    })}`,
  );
}

async function startLivePlaybackWithCountIn({
  plan,
  rendered,
  drumGainLinear,
  bufferOffsetSec,
  styleKey,
  timeSig,
  tempo,
  skipCountIn = false,
  /** When true (e.g. resume), do not scroll — avoids “reset” feel; offset already matches the paused bar. */
  skipInitialScroll = false,
}) {
  if (!audioCtx || !plan || !rendered) {
    stopPlayback();
    return;
  }

  let playAt: number;

  if (skipCountIn) {
    hideMetronomeCountInUi();
    stopMetronomeCountInAudio();
    playAt = audioCtx.currentTime + 0.08;
  } else {
    const beatsPerBar = getBeatCount(styleKey, timeSig);
    const countInMeasures = tempo >= METRONOME_HIGH_TEMPO_BPM ? 2 : 1;
    const countInBeats = beatsPerBar * countInMeasures;
    const beatDurSec = 60 / tempo;
    const t0 = audioCtx.currentTime + 0.08;
    const countInDur = countInBeats * beatDurSec;
    playAt = t0 + countInDur;

    const dotEls = [];
    if (metronomeDotsEl && metronomeCountInEl) {
      metronomeDotsEl.innerHTML = "";
      const appendDot = (row) => {
        const d = document.createElement("span");
        d.className = "metronome-dot";
        d.setAttribute("role", "listitem");
        row.appendChild(d);
        dotEls.push(d);
      };
      if (countInMeasures === 2) {
        for (let m = 0; m < 2; m++) {
          const row = document.createElement("div");
          row.className = "metronome-measure-row";
          row.setAttribute("role", "list");
          row.setAttribute(
            "aria-label",
            t("measures.metronomeMeasureAria", { n: m + 1 }),
          );
          for (let b = 0; b < beatsPerBar; b++) appendDot(row);
          metronomeDotsEl.appendChild(row);
        }
      } else {
        const row = document.createElement("div");
        row.className = "metronome-measure-row";
        row.setAttribute("role", "list");
        for (let i = 0; i < countInBeats; i++) appendDot(row);
        metronomeDotsEl.appendChild(row);
      }
      metronomeCountInEl.hidden = false;
    }

    try {
      await scheduleMetronomeCountInAudio({
        t0,
        beatDurSec,
        beatsPerBar,
        countInBeats,
        drumGainLinear,
        dotEls,
      });
    } catch (e) {
      stopPlayback();
      setStatus(
        t("status.metronomeError", { message: String(e.message || e) }),
        true,
      );
      return;
    }

    if (!playing) {
      stopPlayback();
      return;
    }
  }

  if (!playing) {
    stopPlayback();
    return;
  }

  const src = audioCtx.createBufferSource();
  src.buffer = rendered;
  src.connect(audioCtx.destination);
  activeBackingSource = src;
  bufferPlayStartAtAudio = playAt;
  bufferPlayOffsetSec = bufferOffsetSec;

  src.onended = () => {
    if (!playing) return;
    stopPlayback();
    setStatus(
      (plan.warnOnce ? `${plan.warnOnce}\n` : "") +
        t("status.finished", { bars: plan.totalBars }),
    );
  };

  const statusPlaying = `${plan.warnOnce ? `${plan.warnOnce}\n` : ""}${t("status.playing")}`;

  playTimeouts.push(
    scheduleAtAudioTime(playAt, () => {
      hideMetronomeCountInUi();
      stopMetronomeCountInAudio();
      if (!playing) return;
      setStatus(statusPlaying);
    }),
  );

  scheduleBarHighlightsFromBufferTime(plan, playAt, bufferOffsetSec);

  try {
    setPlayChartButtonLoading(false);
    setStatus(
      skipCountIn
        ? statusPlaying
        : `${plan.warnOnce ? `${plan.warnOnce}\n` : ""}${t("status.countIn")}`,
    );
    src.start(playAt, bufferOffsetSec);
    updateMeasuresSeekableClass();
    if (!skipInitialScroll) {
      scrollToPlaybackMeasureByIndex(
        initialMeasureIndexForBuffer(plan, bufferOffsetSec),
      );
    }
  } catch (e) {
    stopPlayback();
    setStatus(String(e.message || e), true);
  }
}

async function resumePlayChart() {
  if (!playbackPaused || !livePlaybackPlan || !liveRenderedBuffer) {
    void playChart();
    return;
  }
  if (resumePlayChartInFlight) return;

  const snapshotPlan = livePlaybackPlan;
  const snapshotRendered = liveRenderedBuffer;
  const snapshotResumeOff = bufferPlayOffsetSec;
  const snapshotDrumGain = livePlaybackDrumGain;
  const snapshotStyleKey = livePlaybackStyleKey;
  const snapshotTimeSig = livePlaybackTimeSig;
  const snapshotTempo = livePlaybackTempo;

  resumePlayChartInFlight = true;
  try {
    try {
      await ensureAudioGraph();
      await audioCtx.resume();
    } catch (e) {
      setStatus(String(e.message || e), true);
      return;
    }

    if (
      !playbackPaused ||
      livePlaybackPlan !== snapshotPlan ||
      liveRenderedBuffer !== snapshotRendered
    ) {
      return;
    }

    playbackPaused = false;
    pausedPlaybackMeasureIndex = null;
    playing = true;
    applyToolbarDisabledPatch({
      playChart: false,
      stopChart: false,
      playChartButtonText: t("transport.pause"),
    });
    setChartPlaybackUiLocked(true);
    updateMeasuresSeekableClass();

    await startLivePlaybackWithCountIn({
      plan: snapshotPlan,
      rendered: snapshotRendered,
      drumGainLinear: snapshotDrumGain,
      bufferOffsetSec: snapshotResumeOff,
      styleKey: snapshotStyleKey,
      timeSig: snapshotTimeSig,
      tempo: snapshotTempo,
      skipInitialScroll: true,
    });
  } finally {
    resumePlayChartInFlight = false;
  }
}

function onPlayTransportClick(ev?: MouseEvent) {
  const from = ev?.currentTarget;
  if (from instanceof HTMLButtonElement && from.disabled) return;
  if (playbackPaused) {
    void resumePlayChart();
    return;
  }
  if (playing || isLiveBackingOutputActive()) {
    pausePlayback();
    return;
  }
  void playChart();
}

async function playChart() {
  if (playing || playChartInFlight || resumePlayChartInFlight) return;
  playChartInFlight = true;
  try {
    clearLivePlaybackCaches();

    const styleKey = styleSelEl.value;
    const timeSig = timeSigEl.value;
    const tempo = Math.max(20, Math.min(400, Number(tempoEl.value) || 120));
    const repeats = Math.max(1, Math.min(32, Number(songRepeatsEl.value) || 1));

    try {
      await ensureAudioGraph();
      await audioCtx.resume();
    } catch (e) {
      setStatus(String(e.message || e), true);
      return;
    }

    playing = true;
    applyToolbarDisabledPatch({
      playChart: true,
      stopChart: false,
      playChartButtonText: t("transport.loading"),
    });
    setChartPlaybackUiLocked(true);
    scrollToPlaybackMeasureByIndex(0);

    normalizeAllMeasuresSlots(styleKey, timeSig);
    const sustainPct =
      (clampNoteLenPct(inputFiniteNumber(chordLenEl, 80)) ?? 80) / 100;
    const chordGainLinear = Math.max(
      0,
      Math.min(1, (inputFiniteNumber(chordVolEl, 51) / 100) * CHORD_GAIN_MAX),
    );
    const drumGainLinear = Math.max(
      0,
      Math.min(1, (inputFiniteNumber(drumVolEl, 65) / 100) * DRUM_GAIN_MAX),
    );
    const bassGainLinear = Math.max(
      0,
      Math.min(
        1,
        (inputFiniteNumber(bassVolEl, 55) / 100) * BASS_LINE_GAIN_MAX,
      ),
    );
    const bassSustainPct =
      (clampNoteLenPct(inputFiniteNumber(bassLenEl, 45)) ?? 45) / 100;

    setStatus(t("status.renderingBacking"));

    const metronomeDecode = Promise.all([
      getDrumBuffer(audioCtx, METRONOME_COWBELL),
      getDrumBuffer(audioCtx, METRONOME_RIM),
    ]);

    let plan: BackingTrackPlan | null = null;
    try {
      plan = await buildBackingTrackPlan({
        measures,
        styleKey,
        timeSig,
        tempo,
        repeats,
        embellishOn: !!embellishOnEl?.checked,
        decodeCtx: audioCtx,
        sustainPct,
        bassVolumePct: Math.max(
          0,
          Math.min(100, inputFiniteNumber(bassVolEl, 55)),
        ),
        bassSustainPct,
      });
    } catch (e) {
      stopPlayback();
      setStatus(String(e.message || e), true);
      return;
    }

    if (!playing) {
      stopPlayback();
      return;
    }

    if (!plan) {
      stopPlayback();
      setStatus(t("status.stopped"));
      return;
    }

    let rendered: AudioBuffer | undefined;
    try {
      rendered = await renderOfflineBackingBuffer(
        plan,
        chordGainLinear,
        drumGainLinear,
        bassGainLinear,
      );
    } catch (e) {
      stopPlayback();
      setStatus(
        t("status.renderFailed", { message: String(e.message || e) }),
        true,
      );
      return;
    }

    try {
      await metronomeDecode;
    } catch (e) {
      stopPlayback();
      setStatus(
        t("status.metronomeError", { message: String(e.message || e) }),
        true,
      );
      return;
    }

    if (!playing) {
      stopPlayback();
      return;
    }

    livePlaybackPlan = plan;
    liveRenderedBuffer = rendered;
    livePlaybackDrumGain = drumGainLinear;
    livePlaybackStyleKey = styleKey;
    livePlaybackTimeSig = timeSig;
    livePlaybackTempo = tempo;
    bufferPlayOffsetSec = 0;

    await startLivePlaybackWithCountIn({
      plan,
      rendered,
      drumGainLinear,
      bufferOffsetSec: 0,
      styleKey,
      timeSig,
      tempo,
    });
  } finally {
    playChartInFlight = false;
  }
}

export function attachChordChartApp(): void {
  if (!bindChordChartDomRefs()) {
    notifyAppInitOverlay(true, t("status.initChartFailed"), true);
    return;
  }

  if (!chordChartListenersAttached) {
    chordChartListenersAttached = true;

    /* DOM disabled is owned here — not React `disabled` props, or re-renders reset them. */
    applyToolbarDisabledPatch({
      playChart: true,
      stopChart: true,
      exportMp3: true,
      playChartButtonText: t("transport.play"),
    });

    addMeasureBtn.addEventListener("click", () => {
      const bc = getBeatCount(styleSelEl?.value, timeSigEl?.value);
      measures.push({ slots: Array(bc).fill(""), symbols: [] });
      renderMeasures();
    });

    playChartBtn.addEventListener("click", (e) => onPlayTransportClick(e));
    playChartBtnMobile?.addEventListener("click", (e) =>
      onPlayTransportClick(e),
    );
    measuresEl.addEventListener(
      "click",
      (e) => {
        if (
          !playing ||
          !activeBackingSource ||
          !livePlaybackPlan ||
          playbackPaused
        )
          return;
        const t = e.target;
        if (!(t instanceof Element)) return;
        const cell = t.closest(".measure-cell");
        if (!cell || !measuresEl.contains(cell)) return;
        const idx = Number(cell.dataset.index);
        if (!Number.isFinite(idx)) return;
        e.preventDefault();
        e.stopPropagation();
        seekPlaybackToMeasure(idx);
      },
      true,
    );
    const onStopClick = () => {
      stopPlayback();
      setStatus(t("status.stopped"));
    };
    stopChartBtn.addEventListener("click", onStopClick);
    stopChartBtnMobile?.addEventListener("click", onStopClick);

    function onMixControlInput() {
      applyMixFromControls();
      updateMixReadouts();
      saveMixPrefsToStorage();
    }
    populateInstrumentSelects();
    loadMixPrefsFromStorage();
    applyMixFromControls();
    for (const el of [
      chordVolEl,
      drumVolEl,
      bassVolEl,
      bassLenEl,
      chordLenEl,
    ].filter(Boolean)) {
      el?.addEventListener("input", onMixControlInput);
      el?.addEventListener("change", onMixControlInput);
    }
    function onInstrumentChange() {
      saveMixPrefsToStorage();
      applyLiveSynthPatches();
    }
    chordInstrumentEl?.addEventListener("change", onInstrumentChange);
    bassInstrumentEl?.addEventListener("change", onInstrumentChange);
    embellishOnEl?.addEventListener("change", () => saveMixPrefsToStorage());
    updateMixReadouts();

    for (const el of [tempoEl, timeSigEl, keySigEl, styleSelEl]) {
      el?.addEventListener("change", () => {
        if (el === timeSigEl || el === styleSelEl) {
          normalizeAllMeasuresSlots(styleSelEl?.value, timeSigEl?.value);
          renderMeasures();
        }
        updateChartHead();
        updateDrumWarning();
      });
    }

    songSelectEl?.addEventListener("change", () => {
      if (!songSelectEl || songSelectEl.disabled) return;
      const v = songSelectEl.value;
      if (v === "" || v === "_empty") {
        updateSongActionState();
        return;
      }
      if (v.startsWith("builtin:")) applyBuiltInSong(Number(v.slice(8)));
      else if (v.startsWith("user:")) applyUserSong(v.slice(5));
      updateSongActionState();
    });

    btnImportIreal?.addEventListener("click", openImportDialog);
    btnExportIreal?.addEventListener("click", openExportDialog);

    btnSaveSong?.addEventListener("click", saveCurrentToLibrary);
    btnNewSong?.addEventListener("click", newSongInLibrary);
    btnDeleteSong?.addEventListener("click", deleteCurrentUserSong);
    btnExportMp3?.addEventListener("click", () => openExportMp3Dialog());

    sf2LocaleChangeListener = () => {
      refreshImperativeSelectLabelsForLocale();
    };
    window.addEventListener("sf2-locale-change", sf2LocaleChangeListener);
  }

  if (!chartDialogClickDelegationAttached) {
    chartDialogClickDelegationAttached = true;
    const dialogButtonSelector =
      "#import-confirm, #import-cancel, #export-generate, #export-copy, #export-close, #export-select-all, #export-select-none, #export-select-my, #export-mp3-confirm, #export-mp3-cancel";
    document.addEventListener("click", (e) => {
      const t = e.target;
      if (!(t instanceof Element)) return;
      const el = t.closest(dialogButtonSelector);
      if (!el) return;
      switch (el.id) {
        case "import-confirm":
          runImportFromDialog();
          break;
        case "import-cancel":
          chordChartUiBridge?.closeImportDialog();
          break;
        case "export-generate":
          generateExportUrl();
          break;
        case "export-copy":
          void copyExportUrl();
          break;
        case "export-close":
          chordChartUiBridge?.closeExportDialog();
          break;
        case "export-select-all":
          document.querySelectorAll(".export-cb").forEach((c) => {
            (c as HTMLInputElement).checked = true;
          });
          break;
        case "export-select-none":
          document.querySelectorAll(".export-cb").forEach((c) => {
            (c as HTMLInputElement).checked = false;
          });
          break;
        case "export-select-my":
          document.querySelectorAll(".export-cb").forEach((c) => {
            (c as HTMLInputElement).checked = (
              c as HTMLInputElement
            ).value.startsWith("user:");
          });
          break;
        case "export-mp3-confirm": {
          const incl = !!(
            document.getElementById(
              "exportMp3IncludeMetronome",
            ) as HTMLInputElement | null
          )?.checked;
          chordChartUiBridge?.closeExportMp3Dialog();
          void exportSongToMp3(incl);
          break;
        }
        case "export-mp3-cancel":
          chordChartUiBridge?.closeExportMp3Dialog();
          break;
        default:
          break;
      }
    });
  }

  populateSelects();
  updateChartHead();
  renderMeasures();
  updateSongActionState();

  if (chordChartAsyncInitStarted) return;
  chordChartAsyncInitStarted = true;

  void (async () => {
    try {
      notifyAppInitOverlay(true, t("init.loadingDrumIndex"), false);
      if (loadingBanner) {
        loadingBanner.classList.remove("is-error");
        loadingBanner.textContent = t("init.loadingDrumIndex");
      }
      await loadDrumManifest();
      populateSelects();
      await loadDefaultSongList();
      updateChartHead();
      renderMeasures();
      updateDrumWarning();

      notifyAppInitOverlay(true, t("init.downloadingSoundFont"), false);
      if (loadingBanner)
        loadingBanner.textContent = t("init.downloadingSoundFont");
      await ensureSf2Loaded();

      notifyAppInitOverlay(true, t("init.preparingSynth"), false);
      if (loadingBanner) loadingBanner.textContent = t("init.preparingSynth");
      await ensureAudioGraph();

      notifyAppInitOverlay(false);
      if (loadingBanner) {
        loadingBanner.textContent = "";
        loadingBanner.classList.remove("is-error");
      }
      applyToolbarDisabledPatch({
        playChart: false,
        exportMp3: false,
        playChartButtonText: t("transport.play"),
      });
      const usage = t("status.usageHelp");
      const prev = (
        statusEl?.textContent ??
        statusRailEl?.textContent ??
        ""
      ).trim();
      setStatus(
        prev
          ? t("status.readyWithHelp", { prev, usage })
          : t("status.readyFirstTime", { usage }),
      );
    } catch (e) {
      const err = e as Error;
      const detail = String(err.message || e);
      notifyAppInitOverlay(
        true,
        t("status.couldNotFinishLoading", { detail }),
        true,
      );
      if (loadingBanner) {
        loadingBanner.classList.add("is-error");
        loadingBanner.textContent = t("status.loadError");
      }
      setStatus(detail, true);
      applyToolbarDisabledPatch({
        playChart: false,
        exportMp3: false,
        playChartButtonText: t("transport.play"),
      });
    }
  })();
}
