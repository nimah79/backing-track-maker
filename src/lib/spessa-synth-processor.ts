/**
 * AudioWorklet: runs SpessaSynth for the live graph (replaces ScriptProcessorNode).
 */
// @ts-nocheck — worklet global APIs + SpessaSynth patch types are not fully modeled here.

import { SoundBankLoader, SpessaSynthProcessor } from "spessasynth_core";
import {
  BASS_INSTRUMENT_OPTIONS,
  CHORD_INSTRUMENT_OPTIONS,
} from "./instrument-presets";
import {
  findPresetBySubstr,
  findPresetForInstrumentOption,
} from "./preset-resolve";

const BASS_LINE_CHANNEL = 1;
const RENDER_QUANTUM = 128;

function findBassFallbackPreset(synth: SpessaSynthProcessor) {
  const list = synth.soundBankManager.presetList;
  return list.find((p) => /bass/i.test(p.name) && /electric/i.test(p.name));
}

function applyGuitarBassPatches(
  synth: SpessaSynthProcessor,
  guitarSub: string,
  bassSub: string,
) {
  const gSub = (guitarSub || "Guitar-Jazz 1965 Har").trim();
  const bSub = (bassSub || "Bass-Electric").trim();
  const guitarPreset =
    findPresetForInstrumentOption(synth, gSub, CHORD_INSTRUMENT_OPTIONS) ||
    findPresetBySubstr(synth, gSub);
  if (!guitarPreset) {
    throw new Error(`Preset "${gSub}" not found.`);
  }
  const { name: _n, isAnyDrums: _d, ...patch } = guitarPreset;
  synth.midiChannels[0].stopAllNotes(true);
  synth.midiChannels[0].setPatch(patch);

  const bassPreset =
    findPresetForInstrumentOption(synth, bSub, BASS_INSTRUMENT_OPTIONS) ||
    findPresetBySubstr(synth, bSub) ||
    findBassFallbackPreset(synth);
  if (bassPreset) {
    const { name: _bn, isAnyDrums: _bd, ...bassPatch } = bassPreset;
    if (synth.midiChannels[BASS_LINE_CHANNEL]) {
      synth.midiChannels[BASS_LINE_CHANNEL].stopAllNotes(true);
      synth.midiChannels[BASS_LINE_CHANNEL].setPatch(bassPatch);
      forceBassChannelMelodic(synth);
    }
  }
}

function forceBassChannelMelodic(synth: SpessaSynthProcessor) {
  const ch = synth.midiChannels[BASS_LINE_CHANNEL];
  if (ch?.drumChannel) {
    ch.setDrumFlag(false);
  }
}

function prewarmSynthInWorklet(synthInstance: SpessaSynthProcessor) {
  const q = RENDER_QUANTUM;
  const L = new Float32Array(q);
  const R = new Float32Array(q);
  for (let i = 0; i < 240; i++) {
    L.fill(0);
    R.fill(0);
    synthInstance.process(L, R, 0, q);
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
  if (synthInstance.midiChannels[BASS_LINE_CHANNEL]) {
    synthInstance.midiChannels[BASS_LINE_CHANNEL].stopAllNotes(true);
  }
}

class SpessaSynthWorkletProcessor extends AudioWorkletProcessor {
  synth: SpessaSynthProcessor | null;
  ready: boolean;
  left: Float32Array;
  right: Float32Array;

  constructor(options: AudioWorkletNodeOptions) {
    super();
    const sr =
      (options.processorOptions as { sampleRate?: number } | undefined)
        ?.sampleRate ?? sampleRate;
    this.synth = null;
    this.ready = false;
    this.left = new Float32Array(RENDER_QUANTUM);
    this.right = new Float32Array(RENDER_QUANTUM);

    this.port.onmessage = (e: MessageEvent) => {
      const m = e.data as Record<string, unknown> & { type?: string };
      if (m?.type === "stop") {
        if (!this.synth) return;
        const force = m.force !== false;
        try {
          this.synth.midiChannels[0].stopAllNotes(force);
          if (this.synth.midiChannels[BASS_LINE_CHANNEL]) {
            this.synth.midiChannels[BASS_LINE_CHANNEL].stopAllNotes(force);
          }
        } catch {
          /* ignore */
        }
        return;
      }
      if (m?.type === "setPatches") {
        if (!this.synth) return;
        try {
          applyGuitarBassPatches(
            this.synth,
            String(m.guitarPresetSubstr ?? ""),
            String(m.bassPresetSubstr ?? ""),
          );
        } catch (err) {
          this.port.postMessage({
            type: "patchError",
            message: String((err as Error)?.message || err),
          });
        }
        return;
      }
      if (m?.type !== "init") return;

      void (async () => {
        try {
          const {
            sf2Buffer,
            guitarPresetSubstr,
            bassPresetSubstr,
            sampleRate: srOpt,
          } = m as {
            sf2Buffer: ArrayBuffer;
            guitarPresetSubstr: string;
            bassPresetSubstr: string;
            sampleRate?: number;
          };
          const rate = srOpt ?? sr;
          const s = new SpessaSynthProcessor(rate, {
            enableEventSystem: false,
            enableEffects: false,
          });
          const bank = SoundBankLoader.fromArrayBuffer(sf2Buffer);
          s.soundBankManager.addSoundBank(bank, "main");
          await s.processorInitialized;
          s.setMasterParameter("autoAllocateVoices", true);

          applyGuitarBassPatches(s, guitarPresetSubstr, bassPresetSubstr);

          prewarmSynthInWorklet(s);
          this.synth = s;
          this.ready = true;
          this.port.postMessage({ type: "ready" });
        } catch (err) {
          this.port.postMessage({
            type: "error",
            message: String((err as Error)?.message || err),
          });
        }
      })();
    };
  }

  process(_inputs: Float32Array[][], outputs: Float32Array[][]) {
    const outL = outputs[0][0];
    const outR = outputs[0][1];
    const n = outL.length;

    if (!this.ready || !this.synth) {
      outL.fill(0);
      outR.fill(0);
      return true;
    }

    for (let off = 0; off < n; off += RENDER_QUANTUM) {
      const q = Math.min(RENDER_QUANTUM, n - off);
      if (q === RENDER_QUANTUM) {
        this.left.fill(0);
        this.right.fill(0);
        this.synth.process(this.left, this.right, 0, RENDER_QUANTUM);
        outL.set(this.left, off);
        outR.set(this.right, off);
      } else {
        this.left.fill(0);
        this.right.fill(0);
        this.synth.process(this.left, this.right, 0, RENDER_QUANTUM);
        for (let i = 0; i < q; i++) {
          outL[off + i] = this.left[i];
          outR[off + i] = this.right[i];
        }
      }
    }
    return true;
  }
}

registerProcessor("spessa-synth", SpessaSynthWorkletProcessor);
