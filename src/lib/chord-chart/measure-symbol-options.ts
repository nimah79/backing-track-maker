/** Symbol ids / short glyphs for measure markings (shared by chart-app and Add-symbol UI). */
import { t } from "@/i18n/runtime";

export const SYMBOL_OPTIONS: { id: string; short: string }[] = [
  { id: "repeatOneBar", short: "%" },
  { id: "repeatTwoBars", short: "%%" },
  { id: "noChord", short: "NC" },
  { id: "fermata", short: "𝄐" },
  { id: "invisibleRoot", short: "Inv" },
  { id: "leftBarSingle", short: "|←" },
  { id: "rightBarSingle", short: "→|" },
  { id: "leftBarDouble", short: "‖←" },
  { id: "rightBarDouble", short: "→‖" },
  { id: "leftRepeat", short: "𝄆" },
  { id: "rightRepeat", short: "𝄇" },
  { id: "ending1", short: "1." },
  { id: "ending2", short: "2." },
  { id: "ending3", short: "3." },
  { id: "endingOpen", short: "End" },
  { id: "rehearseA", short: "A" },
  { id: "rehearseB", short: "B" },
  { id: "rehearseC", short: "C" },
  { id: "rehearseD", short: "D" },
  { id: "rehearseIntro", short: "Intro" },
  { id: "rehearseVerse", short: "Verse" },
  { id: "rehearseCoda", short: "Coda" },
  { id: "rehearseSegno", short: "Segno" },
  { id: "dcAlFine", short: "D.C. Fine" },
  { id: "dsAlFine", short: "D.S. Fine" },
  { id: "dcAlCoda", short: "D.C. Coda" },
  { id: "dsAlCoda", short: "D.S. Coda" },
  { id: "fine", short: "fine" },
];

export function symbolLabelForId(id: string): string {
  return t(`symbols.${id}`);
}

export function buildAddSymbolSelectOptions(): {
  value: string;
  label: string;
}[] {
  return [
    { value: "", label: t("symbols.addPlaceholder") },
    ...SYMBOL_OPTIONS.map((s) => ({
      value: s.id,
      label: `${s.short} ${symbolLabelForId(s.id)}`,
    })),
  ];
}
