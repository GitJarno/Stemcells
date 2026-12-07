/**
 * The opening (phone and Mac): "stem" alone, each letter of "cells" budding out in reading order,
 * then a pipe dive as the ground parts and the header wordmark rises in place. Node reads this too.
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

/** Where "stem" ends and "cells" begins: the middle of the gap between the m and the c. */
export const OPENING_EDGE = (spanOf(WORDMARK_STEM).right + spanOf(WORDMARK_CELLS).left) / 2;

/** How far right "stem" starts so it stands centred alone, in the wordmark's units (half this). */
export const OPENING_TUCK = BOX_X + BOX_WIDTH - OPENING_EDGE;

/** The word's height while it stands at the middle, in points (CSS pixels on the Mac). */
export const OPENING_HEIGHT = 34;

/** The x-height midline in wordmark units: letters scale around it so baselines stay aligned. */
const LETTER_MIDLINE_Y = 76;

export interface WordmarkLetter {
  readonly path: string;
  readonly left: number;
  readonly right: number;
  readonly centerX: number;
  readonly centerY: number;
}

/** The five letters of "cells" (`c`, `e`, `l`, `l`, `s`) in reading order, each with its optical centre. */
export const WORDMARK_CELLS_LETTERS: readonly WordmarkLetter[] = OUTLINES.slice(STEM_OUTLINES).map(
  (path) => {
    const { left, right } = spanOf(path);
    return {
      path,
      left,
      right,
      centerX: (left + right) / 2,
      centerY: LETTER_MIDLINE_Y,
    };
  },
);

/** Share of the reveal between consecutive letters of "cells" starting to bud out. */
export const REVEAL_LETTER_STAGGER = 0.11;
/** Share of the reveal each individual letter takes to settle into its kerning. */
export const REVEAL_LETTER_SPAN = 1 - (WORDMARK_CELLS_LETTERS.length - 1) * REVEAL_LETTER_STAGGER;

/**
 * The word's horizontal offset at eased reveal `progress` (0: "stem" centred alone; 1: whole word
 * centred), in the wordmark's units.
 */
export function revealAt(progress: number): { readonly word: number } {
  "worklet";
  return { word: ((1 - progress) * OPENING_TUCK) / 2 };
}

export interface LetterPose {
  readonly opacity: number;
  /** Horizontal offset in points at `OPENING_HEIGHT`. */
  readonly translateX: number;
  /** Vertical offset in points at `OPENING_HEIGHT`. */
  readonly translateY: number;
  readonly scale: number;
}

/**
 * One letter of "cells" (`index` 0..4 for `c`, `e`, `l`, `l`, `s`) at linear reveal `progress`
 * (0..1): emerges smoothly in reading order without a hard clip edge, never spelling "stemls".
 */
export function letterRevealAt(index: number, progress: number): LetterPose {
  "worklet";
  const u = Math.min(
    1,
    Math.max(0, (progress - index * REVEAL_LETTER_STAGGER) / REVEAL_LETTER_SPAN),
  );
  const inv = 1 - u;
  const eased = 1 - inv * inv * inv;
  return {
    opacity: Math.min(1, eased * 1.4),
    translateX: -9 * (1 - eased),
    translateY: 2.5 * (1 - eased),
    scale: 0.86 + 0.14 * eased,
  };
}

/**
 * The choreography, in milliseconds (`stemcells/docs/motion.md`). "cells" buds out letter by
 * letter as "stem" glides into centre; once ready, the word takes a brief breath toward the camera
 * and dives down its pipe as the ground parts cleanly from centre and the header's wordmark rises
 * out of its own pipe in place.
 */
export const OPENING_MOTION = {
  /** "cells" buds out letter by letter and "stem" glides into centre. */
  reveal: 210,
  revealCurve: [0.22, 1, 0.36, 1],
  /**
   * From the first frame (on the Mac, from the app's mount): the word goes by then, whatever the
   * first screen still waits for, so a layout that never settles can't keep the app closed.
   */
  cap: 1200,
  /**
   * The first screen is the last one kept, so it never waits on the network: only a first launch,
   * with nothing kept, waits for a machine's Cells, at most this long from the first frame.
   */
  network: 700,
  /** Center wordmark pipe dive: brief zoom toward the camera, then briskly down the pipe. */
  dive: 180,
  /** When the ground starts parting after the dive begins (as the word drops into the pipe). */
  curtainDelay: 125,
  /** How long the ground takes to part cleanly from centre and dissolve. */
  curtain: 190,
  /** When the header wordmark starts rising out of its pipe after the dive begins. */
  riseDelay: 165,
  /** How long the header wordmark takes to emerge from its pipe and settle to rest. */
  rise: 240,
  /** Reduce Motion: the ground and the word fade out over the first screen. */
  fade: 160,
  fadeCurve: [0, 0, 0.58, 1],
} as const;

/** Total duration the opening overlay stays mounted during exit, in milliseconds. */
export const OPENING_EXIT_MS = Math.max(
  OPENING_MOTION.dive,
  OPENING_MOTION.curtainDelay + OPENING_MOTION.curtain,
);

export interface PipePose {
  readonly scale: number;
  readonly translateY: number;
  readonly opacity: number;
}

const DIVE_CREST = 0.36;
const DIVE_PEAK = { scale: 1.11, translateY: -3 } as const;
const DIVE_MOUTH = { scale: 0.36, translateY: 11 } as const;

/**
 * The center wordmark diving into its pipe, `ms` after exit starts: zooms gently toward the camera
 * first, then accelerates cleanly back down into the pipe mouth and vanishes.
 */
export function pipeDiveAt(ms: number): PipePose {
  "worklet";
  if (ms <= 0) return { scale: 1, translateY: 0, opacity: 1 };
  const p = Math.min(1, ms / OPENING_MOTION.dive);
  if (p <= DIVE_CREST) {
    const u = p / DIVE_CREST;
    const eased = u * (2 - u);
    return {
      scale: 1 + (DIVE_PEAK.scale - 1) * eased,
      translateY: DIVE_PEAK.translateY * eased,
      opacity: 1,
    };
  }
  const u = (p - DIVE_CREST) / (1 - DIVE_CREST);
  const eased = u * u * u;
  return {
    scale: DIVE_PEAK.scale + (DIVE_MOUTH.scale - DIVE_PEAK.scale) * eased,
    translateY: DIVE_PEAK.translateY + (DIVE_MOUTH.translateY - DIVE_PEAK.translateY) * eased,
    opacity: u < 0.2 ? 1 : Math.max(0, 1 - (u - 0.2) / 0.65),
  };
}

const RISE_OUT = 0.42;
const RISE_MOUTH = { scale: 0.48, translateY: 7 } as const;
const RISE_CREST = { scale: 1.08, translateY: -1.5 } as const;

/**
 * The header wordmark emerging from its pipe in place, `ms` after its rise starts: unseen at 0,
 * rises crisply past rest and settles smoothly without jitter.
 */
export function pipeRiseAt(ms: number): PipePose {
  "worklet";
  if (ms <= 0) return { scale: RISE_MOUTH.scale, translateY: RISE_MOUTH.translateY, opacity: 0 };
  const p = Math.min(1, ms / OPENING_MOTION.rise);
  if (p <= RISE_OUT) {
    const u = p / RISE_OUT;
    const inv = 1 - u;
    const eased = 1 - inv * inv * inv;
    return {
      scale: RISE_MOUTH.scale + (RISE_CREST.scale - RISE_MOUTH.scale) * eased,
      translateY: RISE_MOUTH.translateY + (RISE_CREST.translateY - RISE_MOUTH.translateY) * eased,
      opacity: Math.min(1, u / 0.35),
    };
  }
  const u = (p - RISE_OUT) / (1 - RISE_OUT);
  const swing = Math.exp(-5.0 * u) * Math.cos(u * Math.PI * 1.5) * (1 - u);
  return {
    scale: 1 + (RISE_CREST.scale - 1) * swing,
    translateY: RISE_CREST.translateY * swing,
    opacity: 1,
  };
}

/**
 * The share of the bloom's disc its edge softens over, so the ground parts softly from the first
 * frame rather than as a hard-edged hole.
 */
export const BLOOM_SOFT = 0.35;

/** How far each sheet reaches into the disc's ground, in points, so their edges never part. */
export const BLOOM_SEAM = 1;

/**
 * Between these shares of the curtain's eased progress the ground the disc hasn't opened yet thins
 * away, so every corner of the first screen arrives together in one crisp breath.
 */
export const BLOOM_THIN = { from: 0.25, to: 0.85 } as const;

/**
 * How much wider than tall the curtain starts: matches the wordmark's proportions so the ground
 * parts smoothly around the diving word and rounds out as it opens.
 */
export const BLOOM_WIDE = 2.1;

type Point = { readonly x: number; readonly y: number };

/** How much of `[from, to]` is still ahead of `progress`: 1 before it, 0 past it. */
function ahead(progress: number, from: number, to: number): number {
  "worklet";
  return Math.min(1, Math.max(0, (to - progress) / (to - from)));
}

/** How much of the ground the disc hasn't opened still shows at eased curtain `progress`. */
export function groundAt(progress: number): number {
  "worklet";
  return ahead(progress, BLOOM_THIN.from, BLOOM_THIN.to);
}

/** Eased curtain progress (0..1) `ms` after exit starts. */
export function curtainProgressAt(ms: number): number {
  "worklet";
  const p = Math.min(1, Math.max(0, (ms - OPENING_MOTION.curtainDelay) / OPENING_MOTION.curtain));
  const inv = 1 - p;
  return 1 - inv * inv * inv;
}

/**
 * The curtain's bloom, opening cleanly from `from` (screen centre) to clear every corner: a disc
 * of ground with a clear, softly edged middle, and four sheets of ground past its sides.
 */
export function bloomOf(
  window: { readonly width: number; readonly height: number },
  from: Point,
  to: Point = from,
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
 * The curtain bloom at eased `progress` (0..1): wide around the word at first, round as it opens.
 * At 0 the sheets meet over the middle.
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
