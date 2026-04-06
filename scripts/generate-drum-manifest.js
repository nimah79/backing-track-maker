#!/usr/bin/env node
/**
 * Scans assets/sounds/drum/*.m4a and writes assets/drum-manifest.json
 * Filename pattern: {styleKey}-{NN}b{N}bars-{bpm}bpm-[(a|b)-](stop|oneshot|fill-N|first-N|middle-N)
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");
const drumDir = path.join(root, "assets", "sounds", "drum");
const outFile = path.join(root, "assets", "drum-manifest.json");

function parseFilename(name) {
  const base = name.replace(/\.m4a$/i, "");
  const re =
    /^(.*)-(\d+)bpm-(?:([ab])-)?(stop|oneshot|fill-\d+|first-\d+|middle-\d+)$/i;
  const m = base.match(re);
  if (!m) throw new Error(`Unparseable drum file: ${name}`);
  const [, beforeBpm, bpmStr, variantLetter, barKind] = m;
  const mb = beforeBpm.match(/-(\d+)bars$/);
  if (!mb) throw new Error(`No bars segment: ${name}`);
  const bars = Number(mb[1]);
  const beforeBars = beforeBpm.slice(0, -mb[0].length);
  const mm = beforeBars.match(/-(\d{2})$/);
  if (!mm) throw new Error(`No meter segment: ${name}`);
  const meterStr = mm[1];
  const styleKey = beforeBars.slice(0, -mm[0].length);
  return {
    file: `assets/sounds/drum/${name}`,
    styleKey,
    timeSig: `${meterStr[0]}/${meterStr[1]}`,
    bars,
    bpm: Number(bpmStr),
    variantLetter: variantLetter ? variantLetter.toLowerCase() : null,
    barKind: barKind.toLowerCase(),
  };
}

const files = fs.readdirSync(drumDir).filter((f) => f.endsWith(".m4a"));
const entries = files.map((f) => parseFilename(f));

const styleKeys = [...new Set(entries.map((e) => e.styleKey))].sort();
const timeSigs = [...new Set(entries.map((e) => e.timeSig))].sort();

const manifest = {
  version: 1,
  generated: new Date().toISOString(),
  styleKeys,
  timeSigsInLibrary: timeSigs,
  entries,
};

fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, JSON.stringify(manifest, null, 0), "utf8");
console.log(
  `Wrote ${entries.length} entries to ${path.relative(root, outFile)}`,
);
