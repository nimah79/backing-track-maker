// @ts-nocheck — parser state is highly dynamic; narrow types in a follow-up if desired.

/**
 * iReal Pro plain playlist parsing (irealbook:// and irealb:// URL-encoded payloads).
 * Chord tokenizer adapted from ireal-reader (MIT) — https://github.com/pianosnake/ireal-reader
 * irealb obfuscation uses ireal-reader’s block unscramble (same MIT license); chart navigation is parsed here, not via ireal-reader’s Parser (which expands repeats into a flat list).
 */

import * as irealUnscramble from "ireal-reader/unscramble.js";

/** Same magic prefix as ireal-reader (index.js); body after it is 50-char-block scrambled. */
const IREALB_OBFUSCATION_PREFIX = "1r34LbKcu7";

/** iReal chord at start of string (same spirit as ireal-reader). Leading “-” = minor root (e.g. “-D” → normalized to “D-”). */
const CHORD_RE =
  /^-?[A-GW][+\-^dhob#suadlt0-9]*(?:\([^)]*\))*(?:\/[A-G][#b]?)?/;

function resetVars(state) {
  state.measures = [];
  state.barSymbols = [];
  state.startRepeatLocation = null;
  state.endRepeatLocation = null;
  state.lastChord = null;
  state.codaLocation = null;
  state.segnoLocation = null;
  state.timeSignature = null;
  state.thirdEndingImminent = false;
  state.dcAlCodaImminent = false;
  state.dsAlCodaImminent = false;
  state.fineLocation = null;
  state.dcAlFineImminent = false;
}

function createRules(state) {
  function ensureBarSymbolsLen() {
    while (state.barSymbols.length < state.measures.length) {
      state.barSymbols.push([]);
    }
  }

  function addBarSymAt(i, symId) {
    if (i < 0 || !symId) return;
    ensureBarSymbolsLen();
    while (state.barSymbols.length <= i) {
      state.barSymbols.push([]);
    }
    const row = state.barSymbols[i];
    if (!row.includes(symId)) row.push(symId);
  }

  function addBarSymOnCurrent(symId) {
    const i = Math.max(0, state.measures.length - 1);
    addBarSymAt(i, symId);
  }

  const checkForRepeats = (match) => {
    const t = match[1].toLowerCase();
    if (t === "d.c. al 3rd ending") state.thirdEndingImminent = true;
    if (t === "d.c. al fine") state.dcAlFineImminent = true;
    if (t === "d.c. al coda") state.dcAlCodaImminent = true;
    if (t === "d.s. al coda") state.dsAlCodaImminent = true;
    if (t === "fine") state.fineLocation = state.measures.length;
  };

  const setTimeSignature = (match) => {
    state.timeSignature = match[1];
  };

  const pushNull = () => {
    if (state.measures.length === 0) {
      state.measures.push([]);
      state.barSymbols.push([]);
    }
    state.measures[state.measures.length - 1].push(null);
  };

  const repeatLastMeasure = () => {
    if (state.measures.length >= 2) {
      const a = state.measures.length - 2;
      const b = state.measures.length - 1;
      state.measures[b] = state.measures[a];
      ensureBarSymbolsLen();
      state.barSymbols[b] = [...(state.barSymbols[a] || [])];
    }
  };

  const repeatLastMeasureAndAddNew = () => {
    if (state.measures.length >= 1) {
      state.measures[state.measures.length] =
        state.measures[state.measures.length - 1];
    }
  };

  const repeatLastTwoMeasures = () => {
    if (state.measures.length >= 3) {
      state.measures[state.measures.length - 1] =
        state.measures[state.measures.length - 3];
      state.measures[state.measures.length] =
        state.measures[state.measures.length - 2];
    }
  };

  const setStartRepeatLocation = () => {
    createNewMeasure();
    state.startRepeatLocation = state.measures.length - 1;
    state.endRepeatLocation = null;
    addBarSymAt(state.startRepeatLocation, "leftRepeat");
  };

  const setEndRepeatLocation = (match) => {
    const ending = parseInt(match[1], 10);
    if (ending === 1) {
      state.endRepeatLocation = state.measures.length - 1;
      addBarSymOnCurrent("ending1");
    } else if (ending === 2) {
      addBarSymOnCurrent("ending2");
    } else if (ending === 3) {
      addBarSymOnCurrent("ending3");
    }
  };

  const setSegnoLocation = () => {
    state.segnoLocation = state.measures.length - 1;
  };

  const setCodaLocation = () => {
    state.codaLocation = state.measures.length;
  };

  const createNewMeasure = () => {
    if (
      state.measures.length === 0 ||
      state.measures[state.measures.length - 1].length !== 0
    ) {
      state.measures.push([]);
      state.barSymbols.push([]);
    }
  };

  /** Close a repeat for chart playback: emit :| on this bar; expansion is done by the app (expandPlayOrder). */
  const repeatEverythingToEndRepeatLocation = () => {
    if (!state.endRepeatLocation) {
      state.endRepeatLocation = state.measures.length;
    }
    let closeIdx = Math.max(0, state.measures.length - 1);
    const last = state.measures[closeIdx];
    if (last && last.length === 0 && closeIdx > 0) closeIdx -= 1;
    addBarSymAt(closeIdx, "rightRepeat");
    createNewMeasure();
  };

  const repeatRemainingEndings = () => {
    if (state.thirdEndingImminent) {
      repeatEverythingToEndRepeatLocation();
      state.thirdEndingImminent = false;
    }
    if (state.dcAlFineImminent) {
      state.measures.push(...state.measures.slice(0, state.fineLocation));
      state.dcAlFineImminent = false;
    }
    if (state.dcAlCodaImminent) {
      state.measures.push(...state.measures.slice(0, state.codaLocation));
      state.dcAlCodaImminent = false;
    }
    if (state.dsAlCodaImminent) {
      state.measures.push(
        ...state.measures.slice(state.segnoLocation, state.codaLocation),
      );
      state.dsAlCodaImminent = false;
    }
  };

  const normalizeLeadingMinorChord = (chord) => {
    const m = chord.match(/^-([A-G][#b]?)(.*)$/);
    if (!m) return chord;
    const rest = m[2];
    if (rest === "") return `${m[1]}-`;
    if (/^[\d(]/.test(rest)) return `${m[1]}-${rest}`;
    return chord;
  };

  const pushChordInMeasures = (match) => {
    if (state.measures.length === 0) {
      state.measures.push([]);
      state.barSymbols.push([]);
    }
    let chord = normalizeLeadingMinorChord(match[0]);
    if (chord.startsWith("W") && state.lastChord) {
      chord = chord.replace("W", state.lastChord);
    } else {
      state.lastChord = chord.split("/")[0];
    }
    state.measures[state.measures.length - 1].push(chord);
  };

  const onDoubleBarEnd = () => {
    let idx = Math.max(0, state.measures.length - 1);
    const last = state.measures[idx];
    if (last && last.length === 0 && idx > 0) idx -= 1;
    addBarSymAt(idx, "rightBarDouble");
    repeatRemainingEndings();
  };

  const pushRehearsalLetter = (match) => {
    const id = `rehearse${match[1]}`;
    addBarSymOnCurrent(id);
  };

  return [
    { token: "XyQ", description: "Empty space" },
    {
      token: /^\*([A-D])(?=[A-Z0-9[\]LZ|{},\sTNUQZn-]|$)/,
      description: "Rehearsal A–D",
      operation: pushRehearsalLetter,
    },
    { token: /^\*[^\s|[\]{}A-G*]+/, description: "Section / marker" },
    { token: /^<(.*?)>/, description: "Comments", operation: checkForRepeats },
    {
      token: /^T(\d+)/,
      description: "Time signature",
      operation: setTimeSignature,
    },
    {
      token: "x",
      description: "Repeat previous in measure",
      operation: repeatLastMeasure,
    },
    {
      token: "Kcl",
      description: "Repeat prev + new",
      operation: repeatLastMeasureAndAddNew,
    },
    {
      token: "r|XyQ",
      description: "Repeat two measures",
      operation: repeatLastTwoMeasures,
    },
    { token: /^Y+/, description: "Vertical spacers" },
    { token: "n", description: "NC", operation: pushNull },
    { token: "p", description: "Pause" },
    { token: "U", description: "Ending for player" },
    { token: "S", description: "Segno", operation: setSegnoLocation },
    { token: "Q", description: "Coda", operation: setCodaLocation },
    {
      token: "{",
      description: "Start repeat",
      operation: setStartRepeatLocation,
    },
    {
      token: "}",
      description: "End repeat",
      operation: repeatEverythingToEndRepeatLocation,
    },
    { token: "LZ|", description: "Bar", operation: createNewMeasure },
    { token: "|", description: "Bar", operation: createNewMeasure },
    { token: "LZ", description: "Bar", operation: createNewMeasure },
    {
      token: "[",
      description: "Double bar",
      operation: () => {
        createNewMeasure();
        addBarSymOnCurrent("leftBarDouble");
      },
    },
    { token: "]", description: "Double bar end", operation: onDoubleBarEnd },
    {
      token: /^N(\d)/,
      description: "Endings",
      operation: setEndRepeatLocation,
    },
    { token: "Z", description: "Final", operation: repeatRemainingEndings },
    { token: ",", description: "Comma" },
    { token: CHORD_RE, description: "Chord", operation: pushChordInMeasures },
  ];
}

/**
 * irealb:// chord data after `1r34LbKcu7` is scrambled in 50-character blocks (see ireal-reader/unscramble.js,
 * from Accompaniser hints). Unscramble that, then fix “GZL7”-style tokens where ZL was confused with a bar line.
 */
function normalizeIRealObfuscatedChordStream(music) {
  let s = String(music);
  if (s.startsWith(IREALB_OBFUSCATION_PREFIX)) {
    const tail = s.slice(IREALB_OBFUSCATION_PREFIX.length);
    s = irealUnscramble.ireal(tail);
  }
  s = s.replace(/([A-G][#b]?)ZL([0-9])/g, (full, root, dig, offset, str) => {
    const after = str.slice(offset + full.length);
    if (root === "D" && after.startsWith("4")) return full;
    return `${root}${dig}LZ`;
  });
  s = s.replace(/([A-G][#b]?|\))ZL/g, "$1LZ");
  return s;
}

export function parseIRealMeasuresOnly(raw) {
  const pre = normalizeIRealObfuscatedChordStream(String(raw)).replace(
    /\*i(?=T)/gi,
    "",
  );
  const state = {};
  resetVars(state);
  const rules = createRules(state);

  function parse(inputString) {
    let s = inputString;
    while (s.length) {
      s = s.trimStart();
      if (!s.length) break;
      let matched = false;
      for (const rule of rules) {
        if (typeof rule.token === "string" && s.startsWith(rule.token)) {
          if (rule.operation) rule.operation();
          s = s.slice(rule.token.length);
          matched = true;
          break;
        }
        if (rule.token instanceof RegExp) {
          const m = s.match(rule.token);
          if (m && m.index === 0) {
            if (rule.operation) rule.operation(m);
            s = s.slice(m[0].length);
            matched = true;
            break;
          }
        }
      }
      if (!matched) {
        s = s.slice(1);
      }
    }
  }

  parse(pre);
  const measures = [];
  const barSymbols = [];
  for (let i = 0; i < state.measures.length; i++) {
    if (state.measures[i].length !== 0) {
      measures.push(state.measures[i]);
      barSymbols.push(state.barSymbols[i] ? [...state.barSymbols[i]] : []);
    }
  }
  return { measures, barSymbols, timeSignature: state.timeSignature, raw };
}

/**
 * irealb:// plain exports use "Title - rn=Composer==Style=…" before the chord block;
 * irealbook:// uses "Title=Composer=Style=…". Normalize the former so splitPlainIRealPlaylist works.
 *
 * Single-tune irealb links also use doubled "=" between fields, e.g.
 * `Title=Composer==Style=Key==1r34LbKcu7…` (empty transpose). Collapse those runs.
 */
function normalizeIRealbPlainDecoded(decoded) {
  let s = String(decoded);
  s = s.replace(/^([^=\n]+) - rn=([^=]+)==/m, "$1=$2=");
  s = s.replace(/\]\s*=\s*([^=\]\n]+?) - rn=([^=]+)==/g, "]=$1=$2=");
  while (/=([^=\n]+)==/.test(s)) {
    s = s.replace(/=([^=\n]+)==/g, "=$1=");
  }
  return s;
}

/**
 * iReal / irealb often append " Z =playback style=BPM=extra" after the final bar (note the "=" right after Z).
 * Playback style (and tempo) may differ from the header row; strip the suffix from `music` for parsing.
 */
export function extractIRealPlaybackSuffix(music) {
  const s = String(music);
  const re = /\sZ\s+=([^=\n]+)=([^=\n]+)=([^=\n]+)$/;
  const m = s.match(re);
  if (m) {
    const t = Number(m[2].trim());
    const playbackTempo =
      Number.isFinite(t) && t > 0 && t < 500 ? Math.round(t) : null;
    return {
      music: `${s.slice(0, m.index).trimEnd()} Z`,
      playbackStyle: m[1].trim(),
      playbackTempo,
      playbackExtra: m[3].trim(),
    };
  }
  /** irealb sometimes ends with ` ]=playback style=BPM=extra` instead of ` Z =…`. */
  const reAlt = /(?:\s|\])=\s*([^=\n]+)=\s*(\d+)\s*=\s*(\d+)\s*$/;
  const m2 = s.match(reAlt);
  if (m2) {
    const t = Number(m2[2].trim());
    const playbackTempo =
      Number.isFinite(t) && t > 0 && t < 500 ? Math.round(t) : null;
    return {
      music: s.slice(0, m2.index).trimEnd(),
      playbackStyle: m2[1].trim(),
      playbackTempo,
      playbackExtra: m2[3].trim(),
    };
  }
  return {
    music: s,
    playbackStyle: null,
    playbackTempo: null,
    playbackExtra: null,
  };
}

/** irealbook://… or irealb://… */
export function decodeIRealHref(href) {
  const t = String(href).trim();
  const mBook = t.match(/^irealbook:\/\/(.+)/i);
  const mB = t.match(/^irealb:\/\/(.+)/i);
  const body = mBook ? mBook[1] : mB ? mB[1] : t;
  let decoded: string;
  try {
    decoded = decodeURIComponent(body);
  } catch {
    decoded = decodeURIComponent(body.replace(/%(?![0-9A-Fa-f]{2})/g, "%25"));
  }
  return mB ? normalizeIRealbPlainDecoded(decoded) : decoded;
}

function plausibleSongMeta(title, composer, style) {
  const t = String(title).trim();
  const c = String(composer).trim();
  const st = String(style).trim();
  if (t.length < 2 || /^(n|x|faience)$/i.test(t)) return false;
  if (t.includes("|") || t.includes("{") || t.includes("[")) return false;
  if (c.includes("|") || c.includes("{") || c.includes("[")) return false;
  if (st.includes("|") || st.includes("{") || st.includes("[")) return false;
  if (t.length > 140 || c.length > 120) return false;
  return true;
}

/**
 * `afterKey` is the substring after `Title=Composer=Style=Key` — it begins with `=`.
 * Empty transpose is encoded as two consecutive `=` in irealb (`…=Key==music`), normalized to `…=Key=music`
 * so `music` can start immediately after the first `=`. Music may contain `=` (e.g. playback tail), so we
 * cannot treat "next `=`" as the music boundary in that case.
 */
function parseTransposeAndMusicOffset(afterKey) {
  const ak = String(afterKey);
  if (!ak.startsWith("=")) return null;
  const rest = ak.slice(1);
  if (
    rest.startsWith(IREALB_OBFUSCATION_PREFIX) ||
    rest.startsWith("{*") ||
    /^\[[*]/i.test(rest)
  ) {
    return { transpose: "", musicOffsetFromAfterKey: 1 };
  }
  const q = rest.indexOf("=");
  if (q === -1) return null;
  return {
    transpose: rest.slice(0, q),
    musicOffsetFromAfterKey: 1 + q + 1,
  };
}

/**
 * Plain playlist: Title=Composer=Style=Key=transpose?=music
 * First tune has no leading "="; later tunes often follow " ]=Name=" or " =Name=".
 */
export function splitPlainIRealPlaylist(decoded) {
  const text = String(decoded).trimStart();
  const fourRe = /^([^=]+)=([^=]+)=([^=]+)=([^=]+)/;
  /** After space, final-bar `Z`, or repeat close `]` — next tune is `=Title=…`. */
  const next4Re = /(?:\s|Z|\])=([^=]+)=([^=]+)=([^=]+)=([^=]+)/g;
  const matches = [];
  const fm = fourRe.exec(text);
  if (!fm || !plausibleSongMeta(fm[1], fm[2], fm[3])) return [];
  const afterFirstKey = text.slice(fm.index + fm[0].length);
  const ft = parseTransposeAndMusicOffset(afterFirstKey);
  if (!ft) return [];
  matches.push({
    title: fm[1].trim(),
    composer: fm[2].trim(),
    style: fm[3].trim(),
    key: fm[4].trim(),
    transpose: String(ft.transpose).trim(),
    headerStart: fm.index,
    endMeta: fm.index + fm[0].length + ft.musicOffsetFromAfterKey,
  });
  for (;;) {
    const m = next4Re.exec(text);
    if (m === null) break;
    if (!plausibleSongMeta(m[1], m[2], m[3])) continue;
    const afterKey = text.slice(m.index + m[0].length);
    const kt = parseTransposeAndMusicOffset(afterKey);
    if (!kt) continue;
    matches.push({
      title: m[1].trim(),
      composer: m[2].trim(),
      style: m[3].trim(),
      key: m[4].trim(),
      transpose: String(kt.transpose).trim(),
      headerStart: m.index,
      endMeta: m.index + m[0].length + kt.musicOffsetFromAfterKey,
    });
  }
  matches.sort((a, b) => a.headerStart - b.headerStart);
  const uniq = [];
  for (const x of matches) {
    if (!uniq.length || uniq[uniq.length - 1].headerStart !== x.headerStart)
      uniq.push(x);
  }
  const songs = [];
  for (let i = 0; i < uniq.length; i++) {
    const start = uniq[i].endMeta;
    let end = i + 1 < uniq.length ? uniq[i + 1].headerStart : text.length;
    if (i + 1 < uniq.length && (text[end] === "]" || text[end] === "Z")) {
      end += 1;
    }
    let music = text.slice(start, end).trim();
    music = music
      .replace(/faience\s*\[\/url\]/gi, "")
      .replace(/\[\/url\]/gi, "");
    const pb = extractIRealPlaybackSuffix(music);
    songs.push({
      title: uniq[i].title,
      composer: uniq[i].composer,
      style: uniq[i].style,
      key: uniq[i].key,
      transpose: uniq[i].transpose,
      music: pb.music,
      playbackStyle: pb.playbackStyle,
      playbackTempo: pb.playbackTempo,
      playbackExtra: pb.playbackExtra,
    });
  }
  return songs;
}

/** iReal "h" after root = half-diminished (m7♭5). */
export function normalizeIRealChordSymbol(sym) {
  if (sym == null || sym === "") return sym;
  let s = String(sym).trim();
  const paren = s.indexOf("(");
  if (paren > 0) {
    s = s.slice(0, paren).trim();
  }
  s = s.replace(/^([A-G][#b]?)s(?=[A-G])/i, "$1"); // stacked chord prefix
  s = s.replace(/^([A-G][#b]?)f(?=[A-G])/i, "$1"); // alternate stack
  s = s.replace(/^([A-G][#b]?)l(?=[A-G])/i, "$1"); // slash stack
  s = s.replace(/^([A-G][#b]?)h7/i, "$1m7b5");
  s = s.replace(/^([A-G][#b]?)h(?=\d|$|\(|\/)/i, "$1m7b5");
  return s;
}

/** "44" → "4/4", "34" → "3/4" */
export function iRealTsToTimeSig(ts) {
  if (!ts || String(ts).length !== 2) return "4/4";
  const a = ts[0];
  const b = ts[1];
  if (!/[0-9]/.test(a) || !/[0-9]/.test(b)) return "4/4";
  return `${a}/${b}`;
}

/** "A-" → { letter: "A", minor: true }; "Bb" → { letter: "Bb", minor: false } */
export function parseIRealKey(keyField) {
  const k = String(keyField || "").trim();
  if (k.endsWith("-")) {
    return {
      letter: k.slice(0, -1).replace("b", "b").replace("#", "#"),
      minor: true,
    };
  }
  return { letter: k || "C", minor: false };
}

function spreadChordsToSlots(chords, beatCount) {
  const ch = chords.map((c) =>
    c == null ? null : normalizeIRealChordSymbol(c),
  );
  const slots = Array(beatCount).fill("");
  const n = ch.filter((c) => c !== undefined).length;
  if (n === 0) return slots;
  const nonNull = ch.filter((c) => c != null);
  if (nonNull.length === 0) {
    return slots;
  }
  if (nonNull.length === 1) {
    slots[0] = nonNull[0];
    return slots;
  }
  if (nonNull.length > beatCount) {
    for (let b = 0; b < beatCount; b++) {
      const idx = Math.min(
        nonNull.length - 1,
        Math.floor((b * nonNull.length) / beatCount),
      );
      slots[b] = nonNull[idx];
    }
    return slots;
  }
  if (nonNull.length === beatCount) {
    for (let i = 0; i < beatCount; i++) slots[i] = nonNull[i] || "";
    return slots;
  }
  /** Two chords in a bar: iReal treats them as half-bar each (e.g. 4/4 → beats 1 and 3), not beat 1 and beat 4. */
  if (nonNull.length === 2 && beatCount >= 2) {
    slots[0] = nonNull[0];
    const secondIx = Math.min(Math.floor(beatCount / 2), beatCount - 1);
    slots[secondIx] = nonNull[1];
    return slots;
  }
  for (let i = 0; i < nonNull.length; i++) {
    const idx =
      nonNull.length === 1
        ? 0
        : Math.round((i * (beatCount - 1)) / (nonNull.length - 1));
    slots[Math.min(idx, beatCount - 1)] = nonNull[i];
  }
  return slots;
}

/**
 * @returns {{ slots: string[], symbols: string[] }[]}
 */
export function iRealMeasuresToAppMeasures(
  irealMeasures,
  beatCount,
  barSymbolsPerMeasure,
) {
  const out = [];
  for (let i = 0; i < irealMeasures.length; i++) {
    const bar = irealMeasures[i];
    const symbols = [...(barSymbolsPerMeasure?.[i] || [])];
    const slots = spreadChordsToSlots(bar, beatCount);
    if (bar.some((c) => c === null)) {
      if (!symbols.includes("noChord")) symbols.push("noChord");
    }
    out.push({ slots, symbols });
  }
  return out;
}

export function parseIRealMusicToApp(music, beatCount) {
  const { measures, timeSignature, barSymbols } = parseIRealMeasuresOnly(music);
  return {
    measures: iRealMeasuresToAppMeasures(measures, beatCount, barSymbols),
    timeSignature: iRealTsToTimeSig(timeSignature),
  };
}

export function guessBpmFromStyle(styleLabel) {
  const s = String(styleLabel || "").toLowerCase();
  if (s.includes("ballad") || s.includes("slow")) return 72;
  if (s.includes("up tempo") || s.includes("up-tempo")) return 200;
  if (s.includes("medium")) return 132;
  if (s.includes("bolero")) return 110;
  if (s.includes("waltz")) return 140;
  if (s.includes("latin")) return 160;
  if (s.includes("double time")) return 160;
  return 120;
}

/** Map iReal style text to drum manifest styleKey (best effort). */
function measureHidesChordForExport(symbols) {
  return (
    Array.isArray(symbols) &&
    (symbols.includes("repeatOneBar") || symbols.includes("repeatTwoBars"))
  );
}

/**
 * Linear iReal chord string from the app’s measures (no { } [ ] nav symbols).
 * Uses T{n}{d} prefix, `|` bar/cell boundaries, `x` carry, `n` NC, `%` repeat bar.
 */
export function appMeasuresToIRealMusic(measures, timeSig, beatCount) {
  const parts = String(timeSig || "4/4").split("/");
  const n = (parts[0] || "4").trim();
  const d = (parts[1] || "4").trim();
  let out = `T${n}${d}`;
  let last = "";
  for (const m of measures) {
    const symbols = m.symbols || [];
    if (measureHidesChordForExport(symbols)) {
      out += "%|";
      continue;
    }
    const slots = Array.isArray(m.slots) ? m.slots.slice(0, beatCount) : [];
    const row = slots.slice();
    while (row.length < beatCount) row.push("");
    const nc = symbols.includes("noChord");
    const cells = [];
    for (let b = 0; b < beatCount; b++) {
      let ch = String(row[b] ?? "").trim();
      if (nc) ch = "n";
      else if (!ch) ch = last ? "x" : "n";
      else last = ch;
      cells.push(`${ch}   `);
    }
    out += `${cells.join("| ")}|`;
  }
  return out;
}

function escIRealMeta(x) {
  return String(x ?? "").replace(/=/g, " ");
}

/**
 * Build a shareable iReal URL (percent-encoded body).
 * - **One song:** `irealb://` plain export (`Title - rn=Composer==Style=Key=…=music`).
 * - **Several songs:** `irealbook://` playlist (`Title=Composer=…`; further tunes: ` =Title=…`).
 */
export function buildIRealbookUrl(songRows) {
  if (songRows.length === 1) {
    const s = songRows[0];
    const title = escIRealMeta(s.title || "Untitled");
    const composer = escIRealMeta(s.composer ?? "Unknown");
    const style = escIRealMeta(s.style ?? "Medium Swing");
    const key = escIRealMeta(s.key ?? "C");
    const tr = String(s.transpose ?? "n");
    const music = String(s.music ?? "");
    const body = `${title} - rn=${composer}==${style}=${key}=${tr}=${music}`;
    return `irealb://${encodeURIComponent(body)}`;
  }

  let body = "";
  for (let i = 0; i < songRows.length; i++) {
    const s = songRows[i];
    const title = escIRealMeta(s.title || "Untitled");
    const composer = escIRealMeta(s.composer ?? "Unknown");
    const style = escIRealMeta(s.style ?? "Medium Swing");
    const key = escIRealMeta(s.key ?? "C");
    const tr = String(s.transpose ?? "n");
    const music = String(s.music ?? "");
    const chunk = `${title}=${composer}=${style}=${key}=${tr}=${music}`;
    if (i === 0) body += chunk;
    else body += ` =${chunk}`;
  }
  return `irealbook://${encodeURIComponent(body)}`;
}

export function matchStyleKey(styleLabel, styleKeys) {
  if (!styleKeys?.length) return null;
  const s = String(styleLabel).toLowerCase();
  const score = (sk) => {
    const parts = sk.replace(/^jazz-/, "").split("-");
    let sc = 0;
    for (const p of parts) {
      if (p.length > 2 && s.includes(p)) sc += 2;
      else if (s.includes(p)) sc += 1;
    }
    if (s.includes("waltz") && sk.includes("waltz")) sc += 5;
    if (s.includes("bossa") && sk.includes("bossa")) sc += 5;
    if (s.includes("latin") && sk.includes("latin")) sc += 5;
    if (s.includes("ballad") && sk.includes("ballad")) sc += 3;
    if (s.includes("swing") && sk.includes("swing")) sc += 2;
    if (s.includes("gypsy") && sk.includes("gypsy")) sc += 3;
    if (s.includes("up tempo") && sk.includes("up-tempo")) sc += 3;
    if (s.includes("medium") && sk.includes("medium")) sc += 1;
    return sc;
  };
  let best = styleKeys[0];
  let bestSc = -1;
  for (const sk of styleKeys) {
    const sc = score(sk);
    if (sc > bestSc) {
      bestSc = sc;
      best = sk;
    }
  }
  return best;
}
