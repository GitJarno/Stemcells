/**
 * The send (`stemcells/docs/motion.md`, The send): what the person typed and attached flies from
 * the composer to where its message lands, the bubble forming round the words on the way, and the
 * message itself shows once its ghost is there. Plain numbers and worklets, so the phone flies the
 * same flight on its UI thread (`line/kit.ts`).
 */

import { type Bezier, LIST_MOTION } from "./listMotion.ts";

export interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export type Share = readonly [number, number];

export const SEND_FLIGHT = {
  /** A short lift takes Move's length; a long way takes longer, never past `most` (ms). */
  least: LIST_MOTION.move.duration,
  most: 520,
  /** The way (px) a flight goes in Move's length, and the ms each further px adds. */
  short: 120,
  perPx: 0.25,
  /** How long a cleared composer's ghost waits for its message before it leaves where it stands. */
  wait: 900,
  /** How long a send may take to clear the composer (pictures uploading) before it is let go. */
  longest: 8000,
  /** Pictures leave the tray in its order, this far apart (ms); the first `staggered` only. */
  stagger: 24,
  staggered: 6,
  /** Shares of the flight: the typed words give way to the message's, and the bubble fills in. */
  words: [0.1, 0.6] as Share,
  fill: [0.15, 0.65] as Share,
  /** The composer's placeholder comes back once the words are this far, off the field. */
  placeholder: 0.3,
  /** The landing: the ghost gives way to the message in place, on Change (`--sc-motion-flick`). */
  cross: 120,
  /** Up on Move's ease out; across eased in and out, so the words rise, then lean into place. */
  rise: LIST_MOTION.move.easing,
  lean: [0.42, 0, 0.58, 1] as Bezier,
} as const;

/** The flight's length (ms) for a way of `distance` px. */
export function flightLength(distance: number): number {
  "worklet";
  const longer = Math.max(0, distance - SEND_FLIGHT.short) * SEND_FLIGHT.perPx;
  return Math.round(Math.min(SEND_FLIGHT.most, SEND_FLIGHT.least + longer));
}

/** How far apart two boxes' top-left corners are (px). */
export function wayBetween(from: Box, to: Box): number {
  "worklet";
  return Math.hypot(to.x - from.x, to.y - from.y);
}

/** When the picture at `index` in the tray leaves, after the first (ms). */
export function pictureDelay(index: number): number {
  "worklet";
  return Math.min(index, SEND_FLIGHT.staggered - 1) * SEND_FLIGHT.stagger;
}

/** How far through `share` the time `t` is, 0 to 1. */
export function within(t: number, share: Share): number {
  "worklet";
  return Math.min(1, Math.max(0, (t - share[0]) / (share[1] - share[0])));
}

/** A `cubic-bezier` easing at `t`, both 0 to 1. */
function eased(curve: Bezier, t: number): number {
  "worklet";
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  const [x1, y1, x2, y2] = curve;
  const at = (s: number, a: number, b: number) => {
    const r = 1 - s;
    return 3 * r * r * s * a + 3 * r * s * s * b + s * s * s;
  };
  let low = 0;
  let high = 1;
  for (let i = 0; i < 24; i++) {
    const mid = (low + high) / 2;
    if (at(mid, x1, x2) < t) low = mid;
    else high = mid;
  }
  return at((low + high) / 2, y1, y2);
}

/** Where a ghost going from `from` to `to` stands at `t`, 0 to 1 of its flight. */
export function flightAt(from: Box, to: Box, t: number): Box {
  "worklet";
  const up = eased(SEND_FLIGHT.rise, t);
  const across = eased(SEND_FLIGHT.lean, t);
  return {
    x: from.x + (to.x - from.x) * across,
    y: from.y + (to.y - from.y) * up,
    width: from.width + (to.width - from.width) * up,
    height: from.height + (to.height - from.height) * up,
  };
}
