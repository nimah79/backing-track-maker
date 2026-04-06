import { Mp3Encoder } from "./lamejs-inlined";

const SUPPORTED_RATES = new Set([
  8000, 11025, 12000, 16000, 22050, 24000, 32000, 44100, 48000,
]);

export function isSampleRateMp3Friendly(sampleRate: number) {
  return SUPPORTED_RATES.has(sampleRate);
}

export function audioBufferToMp3Blob(
  audioBuffer: AudioBuffer,
  bitrateKbps = 192,
): Blob {
  const sampleRate = audioBuffer.sampleRate;
  if (!isSampleRateMp3Friendly(sampleRate)) {
    throw new Error(
      `MP3 export needs a supported sample rate (e.g. 44100 or 48000 Hz). This context is ${sampleRate} Hz.`,
    );
  }

  if (typeof Mp3Encoder !== "function") {
    throw new Error("MP3 encoder failed to load.");
  }

  const ch = Math.min(2, Math.max(1, audioBuffer.numberOfChannels));
  const n = audioBuffer.length;
  const leftF = audioBuffer.getChannelData(0);
  const rightF = ch > 1 ? audioBuffer.getChannelData(1) : leftF;

  const left = new Int16Array(n);
  const right = new Int16Array(n);
  for (let i = 0; i < n; i++) {
    const sl = Math.max(-1, Math.min(1, leftF[i]));
    left[i] = sl < 0 ? sl * 0x8000 : sl * 0x7fff;
    const rv = Math.max(-1, Math.min(1, rightF[i]));
    right[i] = rv < 0 ? rv * 0x8000 : rv * 0x7fff;
  }

  const enc = new Mp3Encoder(ch, sampleRate, bitrateKbps);
  const block = 1152;
  const chunks: Uint8Array[] = [];
  for (let i = 0; i < n; i += block) {
    const lb = left.subarray(i, Math.min(i + block, n));
    const rb = right.subarray(i, Math.min(i + block, n));
    const chunk = enc.encodeBuffer(lb, rb);
    if (chunk.length) chunks.push(new Uint8Array(chunk));
  }
  const flush = enc.flush();
  if (flush.length) chunks.push(new Uint8Array(flush));
  return new Blob(chunks as BlobPart[], { type: "audio/mpeg" });
}
