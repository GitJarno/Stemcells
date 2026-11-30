// One rule for the stages on the Mac and the phone: each reads its word and count while every
// word fits its room; else each reads its icon and count, so the counts never truncate away.
// Pure: the phone's foot bar reads it too (`apps/mobile/src/stemcells/home/StageGlass.tsx`).

/** How the stages read: their words and counts, or their icons and counts. */
export type StageForm = "words" | "icons";

/** A stage's word as drawn, beside the room its stage gives it, both measured in the same unit. */
export interface StageFit {
  readonly need: number;
  readonly room: number;
}

/** Layout's rounding, not a truncation. */
const SLACK = 0.5;

/** Words while every stage's fits, else icons for all: Input, Awake and Asleep read as one set. */
export function stageForm(stages: ReadonlyArray<StageFit>): StageForm {
  return stages.every(({ need, room }) => need <= room + SLACK) ? "words" : "icons";
}
