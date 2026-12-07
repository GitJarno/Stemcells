// Where a new chat's stage stands on a keyboard frame (`DraftStage.tsx`). Typing hands the stage
// to the pond: the chips settle just above the composer, and the scene holds still unless the
// chips would climb past its shore. Pure, and worklets.

/** Air under the options at rest, so the last one never meets the composer. */
export const FOOT = 16;
/** Between the chips and the composer while typing. */
export const TYPING_GAP = 10;
/** Between the scene's shore and the chips, once they have climbed to it. */
export const SHORE_AIR = 8;
/**
 * The composer's inset as upstream hands it over runs past the pill's top: 24 it adds for its hero
 * and 8 its overlay draws above the pill (measured on the iPhone).
 */
export const INSET_PAD = 32;

export interface StageFrame {
  /** The stage's height, and where the headline's top stands on the scene. */
  readonly whole: number;
  readonly headline: number;
  /** The headline and options, measured; where the chips start in them and how tall they are. */
  readonly hero: number;
  readonly chipsAt: number;
  readonly chips: number;
  /** The project's line over the chips while typing. */
  readonly project: number;
  /** The composer's inset with no keyboard: upstream's, less the keyboard React heard. */
  readonly rest: number;
  /** What the composer gives back of its bottom inset once the keyboard is up. */
  readonly giveBack: number;
  /** The keyboard on this frame, how far up it is (0 to 1), and its height as React heard it. */
  readonly keyboard: number;
  readonly share: number;
  readonly heard: number;
}

/** The composer's top on this frame, as the screen's sticky view carries it. */
export function composerTop(frame: StageFrame): number {
  "worklet";
  return frame.whole - frame.rest + INSET_PAD - frame.keyboard + frame.giveBack * frame.share;
}

/** How far the headline and options rise at rest so their foot stays above the composer. */
export function restRise(frame: StageFrame): number {
  "worklet";
  if (frame.whole === 0 || frame.hero === 0) return 0;
  const room = frame.whole - frame.rest;
  return Math.min(frame.headline, Math.max(0, frame.headline + frame.hero + FOOT - room));
}

/** Where the chips' top stands while typing: just above the composer. */
export function typingChipsTop(frame: StageFrame): number {
  "worklet";
  return composerTop(frame) - TYPING_GAP - frame.chips;
}

/** The top of what stands on the composer while typing: the project's line over the chips. */
function typingTop(frame: StageFrame): number {
  "worklet";
  return typingChipsTop(frame) - frame.project;
}

/**
 * How far the scene (and the headline on it) rises on this frame: as at rest, or as far as keeps
 * its shore clear above chips that have settled on the composer. Never past its own headline.
 */
export function sceneRise(frame: StageFrame): number {
  "worklet";
  if (frame.whole === 0 || frame.hero === 0) return 0;
  const shore = frame.headline + SHORE_AIR - typingTop(frame);
  return Math.min(frame.headline, Math.max(restRise(frame), shore, 0));
}

/** How far the chips move from their place under the headline: up, to sit on the composer. */
export function chipsShift(frame: StageFrame): number {
  "worklet";
  if (frame.whole === 0 || frame.hero === 0) return 0;
  const under = frame.headline - sceneRise(frame) + frame.chipsAt;
  return Math.min(0, typingChipsTop(frame) - under);
}

/**
 * Whether the chips can stand between the bar (`top`) and the composer with the keyboard up. Only
 * a screen with no room even for them hands its pickers to upstream's composer row.
 */
export function chipsFit(frame: StageFrame, top: number): boolean {
  if (frame.heard === 0 || frame.whole === 0 || frame.chips === 0) return true;
  return typingTop({ ...frame, keyboard: frame.heard, share: 1 }) >= top;
}
