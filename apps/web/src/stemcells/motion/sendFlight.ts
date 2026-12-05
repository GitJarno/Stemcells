/**
 * The send (`stemcells/docs/motion.md`, The send): across is a flick, up a critically damped
 * spring, on one clock, both measured from a reference send at 60 fps. Plain numbers and
 * worklets, so the phone flies the same flight on its UI thread (`line/kit.ts`).
 */

export interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** A stretch of the flight, in ms of a flight of the reference way. */
export type Share = readonly [number, number];

export const SEND_FLIGHT = {
  /** Time constants (ms): across falls off exponentially, up is a critically damped spring. */
  across: 40,
  up: 52,
  /** The way (px) those constants are for. A longer way stretches them by (way / this) ^ stretch. */
  way: 280,
  stretch: 0.35,
  stretchBounds: [0.8, 1.5] as Share,
  /** Up is within a thousandth of its way after this many of its time constants: the landing. */
  settle: 9.2,
  /** How long a ghost waits in the composer for its message before it leaves where it stands. */
  wait: 900,
  /** How long a send may take to clear the composer (pictures uploading) before it is let go. */
  longest: 8000,
  /** Pictures leave the tray in its order, this far apart (ms); the first `staggered` only. */
  stagger: 24,
  staggered: 6,
  /** The bubble fills in from once the words are nearly across; it never grows, only fills. */
  fill: [90, 360] as Share,
  /** Words taller than a line fly over the feed's own text: their bubble is under them at once. */
  fillTall: [0, 90] as Share,
  /** Typed words that look unlike the message's give way to them here. */
  words: [40, 240] as Share,
  /** The composer's placeholder comes back once the words are off the field. */
  placeholder: [100, 220] as Share,
  /** The landing: the message shows under its ghost, then the ghost goes, on Change. */
  cross: 120,
} as const;

/** The flight for a way of `distance` px: its time constants and its length (ms). */
export interface Flight {
  readonly scale: number;
  readonly across: number;
  readonly up: number;
  readonly length: number;
}

export function flightFor(distance: number): Flight {
  "worklet";
  const [least, most] = SEND_FLIGHT.stretchBounds;
  const ratio = Math.max(1, distance) / SEND_FLIGHT.way;
  const scale = Math.min(most, Math.max(least, ratio ** SEND_FLIGHT.stretch));
  const up = SEND_FLIGHT.up * scale;
  return {
    scale,
    across: SEND_FLIGHT.across * scale,
    up,
    length: Math.round(SEND_FLIGHT.settle * up),
  };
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

/** How far through `share` a flight `ms` in is, 0 to 1. */
export function within(ms: number, share: Share, flight: Flight): number {
  "worklet";
  const t = ms / flight.scale;
  return Math.min(1, Math.max(0, (t - share[0]) / (share[1] - share[0])));
}

/** Where a ghost going from `from` to `to` stands `ms` into its flight. */
export function flightAt(from: Box, to: Box, ms: number, flight: Flight): Box {
  "worklet";
  const done = ms >= flight.length;
  const t = Math.max(0, ms);
  const across = done ? 1 : 1 - Math.exp(-t / flight.across);
  const u = t / flight.up;
  const up = done ? 1 : 1 - (1 + u) * Math.exp(-u);
  return {
    x: from.x + (to.x - from.x) * across,
    y: from.y + (to.y - from.y) * up,
    width: from.width + (to.width - from.width) * up,
    height: from.height + (to.height - from.height) * up,
  };
}

/**
 * Where a ghost stands `ms` in when its target moves on its own (a feed following its end as the
 * keyboard goes, a reply growing above a queued message): it rides the target, carried as far as
 * the target has moved since takeoff (`then`), and flies the rest of the way on the flight's
 * curves. So the words never chase a target up and then down.
 */
export function flightRiding(from: Box, then: Box, now: Box, ms: number, flight: Flight): Box {
  "worklet";
  const flown = flightAt(from, then, ms, flight);
  const shaped = flightAt(from, now, ms, flight);
  return {
    x: flown.x + now.x - then.x,
    y: flown.y + now.y - then.y,
    width: shaped.width,
    height: shaped.height,
  };
}
