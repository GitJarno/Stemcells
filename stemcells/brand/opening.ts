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
 * The choreography, in milliseconds. Every frame moves: "cells" slides out (a Move,
 * `stemcells/docs/motion.md`), and the moment it has and the first screen is ready, the app
 * blooms out of the word's middle while the word flies into the header's wordmark, one gesture
 * on one Move curve that ends as the word lands.
 */
export const OPENING_MOTION = {
  /** "cells" slides out and the pair re-centres. */
  reveal: 300,
  revealCurve: [0, 0, 0.58, 1],
  /**
   * From the first frame (on the Mac, from the app's mount): the word goes by then, whatever the
   * first screen still waits for, so a layout that never settles can't keep the app closed.
   */
  cap: 1500,
  /**
   * The first screen is the last one kept, so it never waits on the network: only a first launch,
   * with nothing kept, waits for a machine's Cells, at most this long from the first frame.
   */
  network: 800,
  /** The bloom and the flight together: the app opens out of the word as it flies. */
  bloom: 450,
  bloomCurve: [0, 0, 0.58, 1],
  /** Reduce Motion: the ground and the word fade out over the first screen (Enter). */
  fade: 200,
  fadeCurve: [0, 0, 0.58, 1],
} as const;

/** With no wordmark to land on, the word has faded by this share of the bloom's progress. */
export const BLOOM_WORD_GONE = 0.7;

/** How soft the bloom's edge is once open, in points (CSS pixels on the Mac). */
export const BLOOM_FEATHER = 48;

/** How far each sheet reaches into the disc's ground, in points, so their edges never part. */
export const BLOOM_SEAM = 1;

/**
 * The bloom from `middle`: a disc of ground, `radius` at full size and clear out to `clear` of it,
 * scaled by progress, and four sheets of ground `edgeAt(progress)` from the middle past its sides.
 * At 0 the sheets meet over the middle; at 1 the clear middle reaches the window's farthest corner.
 */
export function bloomOf(
  window: { readonly width: number; readonly height: number },
  middle: { readonly x: number; readonly y: number },
) {
  const reach = Math.max(
    Math.hypot(middle.x, middle.y),
    Math.hypot(window.width - middle.x, middle.y),
    Math.hypot(middle.x, window.height - middle.y),
    Math.hypot(window.width - middle.x, window.height - middle.y),
  );
  const radius = Math.ceil(reach + BLOOM_FEATHER);
  return {
    radius,
    clear: reach / radius,
    /** A sheet's inner edge from the middle: a point inside the disc's square, so no seam shows. */
    edgeAt: (progress: number) => radius * progress - BLOOM_SEAM,
  };
}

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
