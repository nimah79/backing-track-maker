/**
 * Match SoundFont presets when UI labels differ from internal names (spacing, punctuation, typos).
 */

import type { InstrumentOption } from "./instrument-presets";

type PresetLike = { name: string; isAnyDrums?: boolean };

export function normalizePresetSearchKey(s: string) {
  return String(s)
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "");
}

export function findPresetBySubstr(
  synth: { soundBankManager?: { presetList?: PresetLike[] } },
  substr: string,
): PresetLike | null {
  const list = synth.soundBankManager?.presetList;
  if (!list?.length) return null;
  const t = substr.trim();
  if (!t) return null;

  const exact = list.find((p) => p.name.trim() === t);
  if (exact) return exact;

  const tl = t.toLowerCase();
  const ci = list.find((p) => p.name.toLowerCase().includes(tl));
  if (ci) return ci;

  const inc = list.find((p) => p.name.includes(t));
  if (inc) return inc;

  const key = normalizePresetSearchKey(t);
  if (key.length >= 4) {
    for (const p of list) {
      if (normalizePresetSearchKey(p.name).includes(key)) return p;
    }
  }

  const tokens = t
    .toLowerCase()
    .split(/[^a-z0-9]+/i)
    .filter((w) => w.length >= 3);
  if (tokens.length >= 2) {
    for (const p of list) {
      const pl = p.name.toLowerCase();
      let pos = 0;
      let matched = true;
      for (const tok of tokens) {
        const j = pl.indexOf(tok, pos);
        if (j < 0) {
          matched = false;
          break;
        }
        pos = j + tok.length;
      }
      if (matched) return p;
    }
  }

  return null;
}

export function findPresetForInstrumentOption(
  synth: { soundBankManager?: { presetList?: PresetLike[] } },
  storedValue: string,
  optionList: InstrumentOption[],
): PresetLike | null {
  const opt = optionList.find((o) => o.value === storedValue);
  const tries = [storedValue, ...(opt?.alsoTry ?? [])];
  const seen = new Set<string>();
  for (const q of tries) {
    const k = q.trim();
    if (!k || seen.has(k)) continue;
    seen.add(k);
    const p = findPresetBySubstr(synth, k);
    if (p) return p;
  }
  return null;
}
