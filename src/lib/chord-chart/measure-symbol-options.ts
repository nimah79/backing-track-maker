/** Symbol ids / labels for measure markings (shared by chart-app and Add-symbol UI). */
export const SYMBOL_OPTIONS: { id: string; label: string; short: string }[] = [
  { id: "repeatOneBar", label: "Repeat One Bar", short: "%" },
  { id: "repeatTwoBars", label: "Repeat Two Bars", short: "%%" },
  { id: "noChord", label: "No Chord", short: "NC" },
  { id: "fermata", label: "Fermata", short: "𝄐" },
  { id: "invisibleRoot", label: "Invisible Root", short: "Inv" },
  { id: "leftBarSingle", label: "Left Single Bar Line", short: "|←" },
  { id: "rightBarSingle", label: "Right Single Bar Line", short: "→|" },
  { id: "leftBarDouble", label: "Left Double Bar Line", short: "‖←" },
  { id: "rightBarDouble", label: "Right Double Bar Line", short: "→‖" },
  { id: "leftRepeat", label: "Left Repeat Bar Line", short: "𝄆" },
  { id: "rightRepeat", label: "Right Repeat Bar Line", short: "𝄇" },
  { id: "ending1", label: "Ending 1", short: "1." },
  { id: "ending2", label: "Ending 2", short: "2." },
  { id: "ending3", label: "Ending 3", short: "3." },
  { id: "endingOpen", label: "Ending", short: "End" },
  { id: "rehearseA", label: "Rehearsal A", short: "A" },
  { id: "rehearseB", label: "Rehearsal B", short: "B" },
  { id: "rehearseC", label: "Rehearsal C", short: "C" },
  { id: "rehearseD", label: "Rehearsal D", short: "D" },
  { id: "rehearseIntro", label: "Rehearsal Intro", short: "Intro" },
  { id: "rehearseVerse", label: "Rehearsal Verse", short: "Verse" },
  { id: "rehearseCoda", label: "Rehearsal Coda", short: "Coda" },
  { id: "rehearseSegno", label: "Rehearsal Segno", short: "Segno" },
  { id: "dcAlFine", label: "D.C. al Fine", short: "D.C. Fine" },
  { id: "dsAlFine", label: "D.S. al Fine", short: "D.S. Fine" },
  { id: "dcAlCoda", label: "D.C. al Coda", short: "D.C. Coda" },
  { id: "dsAlCoda", label: "D.S. al Coda", short: "D.S. Coda" },
  { id: "fine", label: "Fine", short: "fine" },
];

export const ADD_SYMBOL_SELECT_OPTIONS: { value: string; label: string }[] = [
  { value: "", label: "+" },
  ...SYMBOL_OPTIONS.map((s) => ({
    value: s.id,
    label: `${s.short} ${s.label}`,
  })),
];
