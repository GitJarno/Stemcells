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

/**
 * The share of the bloom's disc its edge softens over. It grows with the disc, so the ground parts
 * softly from the first frame rather than as a hard-edged hole while the disc is still small.
 */
export const BLOOM_SOFT = 0.3;

/** How far each sheet reaches into the disc's ground, in points, so their edges never part. */
export const BLOOM_SEAM = 1;

/**
 * Between these shares of the bloom's progress the ground the disc hasn't opened yet thins away,
 * so every part of the first screen, its corners too, has come before the word lands.
 */
export const BLOOM_THIN = { from: 0.3, to: 0.8 } as const;

/**
 * The word's own ground: as far as `pad` past its box, softening over `feather` more, in points at
 * its standing size (it scales with the word). The bloom opens around it, so nothing of the app
 * ever shows under the word. It goes as the word lands, from `lands` of the bloom, or once the word
 * has faded where it stands, from `fades`.
 */
export const WORD_GROUND = { pad: 14, feather: 24, lands: 0.92, fades: BLOOM_WORD_GONE } as const;

/**
 * How much wider than tall the bloom starts: as wide as the word's own ground, so the ground parts
 * all around the word at once rather than as a round hole beside it. It rounds out as it opens.
 */
export const BLOOM_WIDE =
  ((OPENING_BOX.width * OPENING_HEIGHT) / OPENING_BOX.height +
    2 * (WORD_GROUND.pad + WORD_GROUND.feather)) /
  (OPENING_HEIGHT + 2 * (WORD_GROUND.pad + WORD_GROUND.feather));

type Point = { readonly x: number; readonly y: number };

/** How much of `[from, to]` is still ahead of `progress`: 1 before it, 0 past it. */
function ahead(progress: number, from: number, to: number): number {
  "worklet";
  return Math.min(1, Math.max(0, (to - progress) / (to - from)));
}

/** How much of the ground the disc hasn't opened still shows at `progress`. */
export function groundAt(progress: number): number {
  "worklet";
  return ahead(progress, BLOOM_THIN.from, BLOOM_THIN.to);
}

/** How much of the word's own ground shows at `progress`, as it lands or where it fades. */
export function wordGroundAt(progress: number, lands: boolean): number {
  "worklet";
  return ahead(progress, lands ? WORD_GROUND.lands : WORD_GROUND.fades, 1);
}

/**
 * The bloom, out of the word's middle as it flies from `from` to `to`: a disc of ground with a
 * clear, softly edged middle, and four sheets of ground past its sides. The disc is drawn once,
 * `radius` at its drawn size, clear out to `clear` of it; `full` is the scale at which its clear
 * middle passes the farthest corner from `to`.
 */
export function bloomOf(
  window: { readonly width: number; readonly height: number },
  from: Point,
  to: Point,
) {
  const reach = Math.max(
    Math.hypot(to.x, to.y),
    Math.hypot(window.width - to.x, to.y),
    Math.hypot(to.x, window.height - to.y),
    Math.hypot(window.width - to.x, window.height - to.y),
  );
  const radius = Math.ceil(Math.hypot(window.width, window.height));
  const clear = 1 - BLOOM_SOFT;
  return {
    radius,
    clear,
    full: reach / (radius * clear),
    from,
    to,
  };
}

/**
 * The bloom at `progress`: its middle, on the word's own path; the disc's scale across and down,
 * wide at first and round at the end; and how far past the middle the sheets' inner edges stand
 * across and down, inside the disc's box, so no seam shows. At 0 the sheets meet over the middle.
 */
export function bloomAt(shape: ReturnType<typeof bloomOf>, progress: number) {
  "worklet";
  const scaleY = shape.full * progress;
  const scaleX = scaleY * (1 + (BLOOM_WIDE - 1) * (1 - progress));
  return {
    x: shape.from.x + (shape.to.x - shape.from.x) * progress,
    y: shape.from.y + (shape.to.y - shape.from.y) * progress,
    scaleX,
    scaleY,
    edgeX: shape.radius * scaleX - BLOOM_SEAM,
    edgeY: shape.radius * scaleY - BLOOM_SEAM,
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
