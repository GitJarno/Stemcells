/**
 * The opening (phone and Mac): "stem" alone at the middle, "cells" sliding out from under it as
 * the pair re-centres, then the word flying into the header's wordmark. Its halves are the
 * wordmark's own outlines, so the pair ends on its kerning. Node reads this too: imports name files.
 */
import { WORDMARK, WORDMARK_VIEW_BOX } from "./mark.ts";

const OUTLINES = WORDMARK.split(/(?=M)/);
/** The outlines that spell "stem": the s, the t's stem and bar, the e and the m's three strokes. */
const STEM_OUTLINES = 7;

export const WORDMARK_STEM = OUTLINES.slice(0, STEM_OUTLINES).join("");
export const WORDMARK_CELLS = OUTLINES.slice(STEM_OUTLINES).join("");

/** A path's horizontal extent: its outlines are absolute pairs (`M`, `L`, `Q`, `Z`). */
export function spanOf(path: string): { readonly left: number; readonly right: number } {
  const xs = [...path.matchAll(/(-?[\d.]+) -?[\d.]+/g)].map((match) => Number(match[1]));
  return { left: Math.min(...xs), right: Math.max(...xs) };
}

const [BOX_X, BOX_Y, BOX_WIDTH, BOX_HEIGHT] = WORDMARK_VIEW_BOX.split(" ").map(Number) as [
  number,
  number,
  number,
  number,
];

/** The whole word's box, in the wordmark's units. */
export const OPENING_BOX = { x: BOX_X, y: BOX_Y, width: BOX_WIDTH, height: BOX_HEIGHT } as const;

/** Where "cells" goes under "stem": the middle of the gap between the m and the c. */
export const OPENING_EDGE = (spanOf(WORDMARK_STEM).right + spanOf(WORDMARK_CELLS).left) / 2;

/** How far left "cells" starts, all of it under "stem", in the wordmark's units. */
export const OPENING_TUCK = BOX_X + BOX_WIDTH - OPENING_EDGE;

/** The word's height while it stands at the middle, in points (CSS pixels on the Mac). */
export const OPENING_HEIGHT = 34;

/**
 * The reveal at `progress` (0: "stem" alone, centred; 1: the whole word), in the wordmark's
 * units: how far right the word stands, so what shows of it stays centred, and how far left
 * "cells" stands, its part left of `OPENING_EDGE` hidden.
 */
export function revealAt(progress: number): { readonly word: number; readonly cells: number } {
  const tucked = (1 - progress) * OPENING_TUCK;
  return { word: tucked / 2, cells: -tucked };
}

/**
 * The choreography, in milliseconds. The reveal is Move's curve (`stemcells/docs/motion.md`); the
 * flight is a critically damped spring from rest (within 2% of `1 - (1 + 7t)e^(-7t)`), starting
 * gently and settling long into its slot, but ending on a known frame for the hand-off.
 */
export const OPENING_MOTION = {
  /** "cells" slides out and the pair re-centres. */
  reveal: 420,
  revealCurve: [0, 0, 0.58, 1],
  /** The whole word stands at least this long before it flies, so it reads. */
  rest: 160,
  /** From the start: the word flies by then, whatever the first screen still waits for. */
  cap: 1500,
  /** Into the header, the content fading in under it. */
  flight: 480,
  flightCurve: [0.2, 0.05, 0.1, 1],
  /** Reduce Motion: the ground and the word fade out over the first screen (Enter). */
  fade: 200,
  fadeCurve: [0, 0, 0.58, 1],
} as const;

/** The phone's launch screen: its image's side, in points, a square with "stem" at its middle. */
export const LAUNCH_SIDE = 120;

/**
 * The phone's launch screen per appearance: the home's ground and the header wordmark's ink in
 * the phone's own theme (`launch.contract.test.ts` on the phone holds them to it), so the first
 * frame the app draws matches it and the word lands in the header's own colour.
 */
export const LAUNCH_LOOKS = {
  night: { ground: "#0d0d0d", ink: "#f5f5f5" },
  paper: { ground: "#fcfcfc", ink: "#27272a" },
} as const;

/**
 * The launch screen's image, as an SVG `pixels` wide: "stem" in `ink`, sized and placed so its
 * middle is the screen's, exactly where the opening draws it first (`revealAt(0)`).
 */
export function launchStemSvg(ink: string, pixels: number): string {
  const side = (LAUNCH_SIDE * BOX_HEIGHT) / OPENING_HEIGHT;
  const middleX = (BOX_X + OPENING_EDGE) / 2;
  const middleY = BOX_Y + BOX_HEIGHT / 2;
  const viewBox = [middleX - side / 2, middleY - side / 2, side, side]
    .map((value) => Number(value.toFixed(3)))
    .join(" ");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" width="${pixels}" height="${pixels}">\n<path fill="${ink}" d="${WORDMARK_STEM}"/>\n</svg>\n`;
}
