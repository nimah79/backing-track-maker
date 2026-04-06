/**
 * Chord / bass SoundFont preset search strings for irealsounds (exact name, else substring match).
 */

export type InstrumentOption = {
  value: string;
  label: string;
  alsoTry?: string[];
};

export const CHORD_INSTRUMENT_OPTIONS: InstrumentOption[] = [
  {
    value: "MasonHamlin-Med Mic0",
    label: "MasonHamlin-Med Mic0",
    alsoTry: [
      "Mason & Hamlin Med Mic 0",
      "Mason Hamlin Med Mic 0",
      "MasonHamlin Med Mic 0",
      "Hamlin Med Mic 0",
    ],
  },
  {
    value: "MasonHamlin-Med Mic1",
    label: "MasonHamlin-Med Mic1",
    alsoTry: [
      "Mason & Hamlin Med Mic 1",
      "Mason Hamlin Med Mic 1",
      "MasonHamlin Med Mic 1",
      "Hamlin Med Mic 1",
    ],
  },
  {
    value: "MasonHamlin-Med Mic2",
    label: "MasonHamlin-Med Mic2",
    alsoTry: [
      "Mason & Hamlin Med Mic 2",
      "Mason Hamlin Med Mic 2",
      "MasonHamlin Med Mic 2",
      "Hamlin Med Mic 2",
    ],
  },
  {
    value: "MasonHamlin-Med Mic3",
    label: "MasonHamlin-Med Mic3",
    alsoTry: [
      "Mason & Hamlin Med Mic 3",
      "Mason Hamlin Med Mic 3",
      "MasonHamlin Med Mic 3",
      "Hamlin Med Mic 3",
    ],
  },
  { value: "Piano with Strings", label: "Piano with Strings" },
  { value: "Organ-B3 Slow Leslie", label: "Organ-B3 Slow Leslie" },
  { value: "Organ-Jazz Basic", label: "Organ-Jazz Basic" },
  { value: "Organ-Jazz Percussiv", label: "Organ-Jazz Percussiv" },
  { value: "Rhodes", label: "Rhodes" },
  { value: "Rhodes Tremolo", label: "Rhodes Tremolo" },
  { value: "Rhodes 2", label: "Rhodes 2" },
  { value: "Rhodes 2 Tremolo", label: "Rhodes 2 Tremolo" },
  { value: "Guitar-1965 Harmony", label: "Guitar-1965 Harmony" },
  { value: "Guitar-Acoustic Nylo", label: "Guitar-Acoustic Nylo" },
  { value: "Guitar-Acoustic Stee", label: "Guitar-Acoustic Stee" },
  { value: "Guitar-Electric Clea", label: "Guitar-Electric Clea" },
  { value: "Guitar-Gypsy", label: "Guitar-Gypsy" },
  { value: "Guitar-Jazz 1965 Har", label: "Guitar-Jazz 1965 Har" },
  { value: "Mandolin", label: "Mandolin" },
  { value: "Mandolin Muted", label: "Mandolin Muted" },
  { value: "Banjo", label: "Banjo" },
  { value: "Strings", label: "Strings" },
  { value: "Synth Pad 1", label: "Synth Pad 1" },
  { value: "Synth Pad 2", label: "Synth Pad 2" },
  { value: "Synth Pad 3", label: "Synth Pad 3" },
  { value: "Tubas", label: "Tubas" },
  { value: "Vibraphone", label: "Vibraphone" },
  { value: "Warm Pad 0", label: "Warm Pad 0" },
  { value: "Warm Pad 1", label: "Warm Pad 1" },
];

export const BASS_INSTRUMENT_OPTIONS: InstrumentOption[] = [
  { value: "Bass-Electric", label: "Bass-Electric" },
  { value: "Bass-Fretless", label: "Bass-Fretless" },
  { value: "Bass-Thumb", label: "Bass-Thumb" },
  { value: "Bass-Moog", label: "Bass-Moog" },
  { value: "Bass-Moog 2", label: "Bass-Moog 2" },
  { value: "Bass-Muted", label: "Bass-Muted" },
  { value: "Bass-Organ", label: "Bass-Organ" },
  { value: "Bass-Picked", label: "Bass-Picked" },
  { value: "Bass-Q Bass", label: "Bass-Q Bass" },
  { value: "Bass-Slap", label: "Bass-Slap" },
  { value: "Bass-Sub", label: "Bass-Sub" },
  { value: "Bass-Upright", label: "Bass-Upright" },
  { value: "Bass-Arco Strings", label: "Bass-Arco Strings" },
];

export const DEFAULT_CHORD_PRESET = "Guitar-Jazz 1965 Har";
export const DEFAULT_BASS_PRESET = "Bass-Electric";
