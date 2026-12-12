// What moves in the koi pond, from the time, the visit's seed and what the person did, and nothing
// else, so any moment can be drawn again and tested. Each visit has its own pads, markings and
// swim, never a loop. Sent words fall in and gather into a new koi, the Cell, which darts away
// while Aski watches.

import { clamp, ease, hash, lerp, sstep } from "../../aski/math.ts";

/** A place on the pond, as shares of its width and height. */
export type Spot = readonly [number, number];

export interface PondEvents {
  /** Words in the field: 1 while there are, easing from `from` at `at`. */
  readonly writing: { readonly from: number; readonly to: number; readonly at: number };
  /** The latest keys, newest last: each a bubble at Aski's mouth. */
  readonly keys: readonly number[];
  /** The last pebble: where it fell, where Aski's attention was then, and when. */
  readonly pebble: { readonly spot: Spot; readonly from: Spot; readonly at: number } | null;
  /** The last words sent: when, where they fell, what they said. */
  readonly sent: { readonly at: number; readonly spot: Spot; readonly words: string } | null;
  /** A finger held on the water: where it is, where Aski's attention was when it came down, and when. */
  readonly held: { readonly spot: Spot; readonly from: Spot; readonly at: number } | null;
  /** A stone skipped across: each place it touches the water, and when. */
  readonly stone: readonly { readonly spot: Spot; readonly at: number }[];
  /** When a shower was called for, and when a paper boat was set on the water. */
  readonly rain: number | null;
  readonly boat: number | null;
}

export const NO_EVENTS: PondEvents = {
  writing: { from: 0, to: 0, at: 0 },
  keys: [],
  pebble: null,
  sent: null,
  held: null,
  stone: [],
  rain: null,
  boat: null,
};

/** The pond's stage: whole cells, and a cell's height over its width as it shows. */
export interface PondStage {
  readonly cols: number;
  readonly rows: number;
  readonly aspect: number;
}

/** One visit's pond: a seed of its own, and the hour where the person is (0 to 24). */
export interface Visit {
  readonly seed: number;
  readonly hour: number;
}

const TAU = Math.PI * 2;
/** A turn round a spot Aski was called to, in seconds. */
const ORBIT = 5;
/** How long Aski takes to come when called, and how long it looks at a pebble. */
const CALL = 1.4;
const LOOK = 5;
/** Where words in the field call it: the middle, a little toward the person. */
const HOME: Spot = [0.5, 0.58];
/** A ring: how fast it spreads (design cells a second) and how long it lives. */
export const RING_SPEED = 8.5;
export const RING_LIFE = 3.2;
/** The shader's arrays. */
export const MAX_RINGS = 32;
export const MAX_MARKS = 56;
export const SPINE = 19;

/** A send, in seconds from it: the words reach the water, gather into the Cell, and it leaves. */
export const SEND = { fall: 0.32, gather: 0.66, leave: 1.5 } as const;

/** The colours a mark can wear; the shader's palette. */
export const TONE = { ink: 0, living: 1, cell: 2, leaf: 3, blossom: 4, pale: 5, glow: 6 } as const;
type Tone = (typeof TONE)[keyof typeof TONE];

/** One character placed by hand: a letter, a petal, a frog's part, a firefly. */
export interface Mark {
  readonly x: number;
  readonly y: number;
  readonly ch: string;
  readonly tone: Tone;
  /** How much shows, and how far under the surface (0 at it). */
  readonly ink: number;
  readonly under: number;
}

// ── Events ───────────────────────────────────────────────────────────────────

const writingAt = (e: PondEvents, t: number): number =>
  lerp(e.writing.from, e.writing.to, ease.inOutCubic(clamp((t - e.writing.at) / CALL, 0, 1)));

const mix = (a: Spot, b: Spot, k: number): Spot => [lerp(a[0], b[0], k), lerp(a[1], b[1], k)];

/**
 * Where Aski is called to at t, as shares: words sent, a finger held on the water, or the latest
 * pebble, gliding there and home again.
 */
function spotAt(e: PondEvents, t: number): Spot {
  const { pebble, sent, held } = e;
  if (sent && (!pebble || sent.at >= pebble.at) && (!held || sent.at >= held.at))
    return mix(sent.spot, HOME, ease.inOutCubic(clamp((t - sent.at - 2) / 2, 0, 1)));
  if (held) return mix(held.from, held.spot, ease.inOutCubic(clamp((t - held.at) / 0.6, 0, 1)));
  if (pebble) {
    const there = mix(pebble.from, pebble.spot, ease.inOutCubic(clamp(t - pebble.at, 0, 1)));
    return mix(there, HOME, ease.inOutCubic(clamp((t - pebble.at - LOOK) / 1.6, 0, 1)));
  }
  return HOME;
}

/** How strongly Aski is called, 0 to 1: by words in the field, a pebble, or words sent. */
function calledAt(e: PondEvents, t: number): number {
  const { pebble, sent, held } = e;
  const looking = pebble
    ? sstep(pebble.at, pebble.at + 0.9, t) *
      (1 - sstep(pebble.at + LOOK, pebble.at + LOOK + 1.6, t))
    : 0;
  const watching = sent
    ? sstep(sent.at, sent.at + 0.3, t) * (1 - sstep(sent.at + 1.6, sent.at + 4, t))
    : 0;
  return Math.max(writingAt(e, t), looking, watching, held ? sstep(held.at, held.at + 0.5, t) : 0);
}

/** Words in the field come or go at t. */
export function writes(e: PondEvents, t: number, on: boolean): PondEvents {
  const to = on ? 1 : 0;
  if (e.writing.to === to) return e;
  return { ...e, writing: { from: writingAt(e, t), to, at: t } };
}

/** A key at t: a bubble at Aski's mouth, at most one a beat. */
export function types(e: PondEvents, t: number): PondEvents {
  const last = e.keys.at(-1);
  if (last !== undefined && t - last < 0.14) return e;
  return { ...e, keys: [...e.keys.filter((k) => t - k < RING_LIFE), t] };
}

/** A pebble falls at a spot (shares of the stage) at t. */
export function dropsPebble(e: PondEvents, t: number, spot: Spot): PondEvents {
  const at: Spot = [clamp(spot[0], 0.06, 0.94), clamp(spot[1], 0.1, 0.9)];
  return { ...e, pebble: { spot: at, from: spotAt(e, t), at: t } };
}

const onWater = (spot: Spot): Spot => [clamp(spot[0], 0.06, 0.94), clamp(spot[1], 0.1, 0.9)];

/**
 * A finger rests on the water at a spot, moves, or (null) lifts: while it rests Aski comes to it
 * and follows it; lifted, Aski lingers a moment where it was.
 */
export function holds(e: PondEvents, t: number, spot: Spot | null): PondEvents {
  if (spot === null) {
    if (!e.held) return e;
    const left = spotAt(e, t);
    return { ...e, held: null, pebble: { spot: left, from: left, at: t - LOOK + 1 } };
  }
  return {
    ...e,
    held: e.held
      ? { ...e.held, spot: onWater(spot) }
      : { spot: onWater(spot), from: spotAt(e, t), at: t },
  };
}

/** How a skipped stone goes: each hop's length (Aski's lengths) and the time to the next. */
const SKIP = [
  [1.5, 0.3],
  [1.05, 0.25],
  [0.72, 0.2],
  [0.48, 0.16],
  [0.3, 0],
] as const;

/**
 * A stone is flicked from one spot toward another at t: it skips on along that line, each hop
 * shorter and sooner, and sinks at the last, where Aski comes to look.
 */
export function skips(e: PondEvents, t: number, from: Spot, to: Spot, P: Pond): PondEvents {
  let dx = (to[0] - from[0]) * P.W,
    dy = (to[1] - from[1]) * P.H;
  const far = Math.hypot(dx, dy) || 1;
  [dx, dy] = [dx / far, dy / far];
  const stone: { spot: Spot; at: number }[] = [];
  let x = to[0] * P.W,
    y = to[1] * P.H,
    at = t;
  for (const [hop, next] of SKIP) {
    const spot: Spot = [x / P.W, y / P.H];
    if (spot[0] < 0.04 || spot[0] > 0.96 || spot[1] < 0.06 || spot[1] > 0.92) break;
    stone.push({ spot, at });
    x += dx * hop * P.len;
    y += dy * hop * P.len;
    at += next;
  }
  const last = stone.at(-1);
  if (!last) return dropsPebble(e, t, to);
  return { ...dropsPebble(e, last.at, last.spot), stone };
}

/** A shower is called for at t. */
export function rains(e: PondEvents, t: number): PondEvents {
  return { ...e, rain: t };
}

/** A paper boat is set on the water at t, unless one is sailing. */
export function sails(e: PondEvents, t: number): PondEvents {
  return e.boat !== null && t - e.boat < BOAT.crossing ? e : { ...e, boat: t };
}

/** Words are sent at t: they fall where Aski was called to. */
export function sends(e: PondEvents, t: number, words: string): PondEvents {
  return { ...e, sent: { at: t, spot: spotAt(e, t), words } };
}

// ── The pond of a visit ──────────────────────────────────────────────────────

/** Distances are in cell widths, across and down; a row is `aspect` of them. */
export interface Pond {
  readonly seed: number;
  readonly W: number;
  readonly H: number;
  readonly aspect: number;
  /** Cell widths to the design's: ripples, light and pace keep their size as cells get finer. */
  readonly scale: number;
  /** The pond: its middle and its half-width and half-height. */
  readonly cx: number;
  readonly cy: number;
  readonly rx: number;
  readonly ry: number;
  /** Aski: its length and half-width, and a turn round a spot. */
  readonly len: number;
  readonly half: number;
  readonly orbit: number;
  /** Lily pads: middle, radius, the notch's angle. The first `lotus` of them flower. */
  readonly pads: readonly (readonly [number, number, number, number])[];
  readonly lotus: number;
  /** Where the moon lies on the water, at night. */
  readonly moon: readonly [number, number];
  /** Aski's markings: where along its noise this visit's koi is drawn from. */
  readonly markings: readonly [number, number];
  /** The visit's own numbers for the swim and the weather. */
  readonly r: readonly number[];
}

const ponds = new Map<string, Pond>();

export function pondOf(stage: PondStage, seed: number): Pond {
  const key = `${stage.cols}x${stage.rows}x${stage.aspect}x${seed}`;
  const known = ponds.get(key);
  if (known) return known;
  const W = stage.cols,
    H = stage.rows * stage.aspect;
  // A little high: the headline stands on the lower shore (`stage.ts`).
  const rx = W * 0.48,
    ry = H * 0.46,
    cx = W / 2,
    cy = H * 0.45;
  // Its figures follow the narrower way, so a wide pane's pond isn't a giant's.
  const span = Math.min(W, H * 1.2);
  const len = Math.max(8, span * 0.26);
  const r = Array.from({ length: 32 }, (_, k) => hash(seed, k, 3));
  // Three or four pads round the edge, kept apart.
  const count = 3 + (r[0]! > 0.5 ? 1 : 0);
  const pads: (readonly [number, number, number, number])[] = [];
  for (let k = 0, a = r[1]! * TAU; pads.length < count && k < 24; k++) {
    a += 1.25 + hash(seed, k, 5) * 1.1;
    const at = 0.6 + 0.22 * hash(seed, k, 6),
      size = (0.03 + 0.035 * hash(seed, k, 7)) * span;
    pads.push([
      cx + rx * at * Math.cos(a),
      // Kept off the lower shore, where the headline stands.
      cy + ry * at * Math.sin(a) * (Math.sin(a) > 0 ? 0.55 : 1),
      size,
      hash(seed, k, 8) * TAU,
    ]);
  }
  pads.sort((a, b) => b[2] - a[2]);
  const pond: Pond = {
    seed,
    W,
    H,
    aspect: stage.aspect,
    scale: W / 66,
    cx,
    cy,
    rx,
    ry,
    len,
    half: len * 0.15,
    orbit: len * 0.55,
    pads,
    lotus: r[2]! < 0.75 ? 1 : 2,
    moon: [cx + rx * (0.2 + 0.4 * r[3]!) * (r[4]! < 0.5 ? -1 : 1), cy - ry * (0.15 + 0.3 * r[5]!)],
    markings: [r[6]! * 40, r[7]! * 40],
    r,
  };
  if (ponds.size > 16) ponds.clear();
  ponds.set(key, pond);
  return pond;
}

/** How dark it is where the person is: 1 at night, 0 by day, easing at dusk and dawn. */
const nightOf = (hour: number): number => Math.max(1 - sstep(5, 6.5, hour), sstep(19.5, 21, hour));

// ── Aski's swim ──────────────────────────────────────────────────────────────

/** The swim's own clock: it runs faster and slower round the wall's, never stopping. */
function swimTime(P: Pond, t: number): number {
  const [a, b] = [P.r[10]! * TAU, P.r[11]! * TAU];
  const f1 = 6.7 * (0.8 + 0.4 * P.r[12]!),
    f2 = 2.9 * (0.8 + 0.4 * P.r[13]!);
  return t - 0.55 * f1 * Math.cos(t / f1 + a) - 0.3 * f2 * Math.cos(t / f2 + b);
}

/**
 * Where it wanders at swim time τ: a cruise round the pond made of three turning circles, of
 * unrelated paces, so the path never repeats. The first is the cruise, the second slowly moves
 * where it is centred, the third a sway; the first always outpaces the other two together, so the
 * koi never stops or doubles back, it curves. Which way it cruises is the visit's.
 */
function wanderAt(P: Pond, tau: number): [number, number] {
  const r = P.r;
  const way = r[14]! < 0.5 ? 1 : -1;
  const circle = (across: number, down: number, period: number, k: number) => {
    const a = tau / (period * (0.8 + 0.4 * r[k]!)) + r[k + 1]! * TAU;
    return [across * P.rx * Math.cos(a), down * P.ry * Math.sin(a)] as const;
  };
  // The cruise is rounder than the pond, so its turns stay wide for a long koi; its slowest point
  // (its narrower reach over its longest period) still outpaces the others at their fastest.
  const [a, b, c] = [
    circle(0.4, 0.56, 7.1 * way, 15),
    circle(0.2, 0.14, -23 * way, 17),
    circle(0.03, 0.05, 3.1 * way, 19),
  ];
  return [P.cx + a[0] + b[0] + c[0], P.cy + a[1] + b[1] + c[1]];
}

const orbitAt = (P: Pond, tq: number): [number, number] => {
  const ph = (tq / ORBIT) * TAU;
  return [P.orbit * 1.35 * Math.cos(ph), P.orbit * 0.75 * Math.sin(ph)];
};

/** Where Aski watches words sent from: beside where they fall, on its own side of them. */
function asideOf(P: Pond, e: PondEvents): [number, number] | null {
  const s = e.sent;
  if (!s) return null;
  const [hx, hy] = headAt(P, { ...e, sent: null }, s.at, s.at);
  const sx = s.spot[0] * P.W,
    sy = s.spot[1] * P.H;
  let dx = hx - sx,
    dy = hy - sy;
  const l = Math.hypot(dx, dy);
  [dx, dy] = l < 1 ? [sx > P.cx ? -1 : 1, 0] : [dx / l, dy / l];
  return [sx + dx * P.len * 0.95, sy + dy * P.len * 0.95];
}

/**
 * Where its head is at `tq` on the swim as it stands at `now`: its wander, drawn toward a turn
 * round the spot it is called to, or beside words it watches land.
 */
function headAt(P: Pond, e: PondEvents, tq: number, now: number): [number, number] {
  const [ex, ey] = wanderAt(P, swimTime(P, tq));
  const w = calledAt(e, now);
  if (w <= 0) return [ex, ey];
  const [u, v] = spotAt(e, now);
  let sx = u * P.W,
    sy = v * P.H,
    tight = 1;
  const aside = e.sent && (!e.pebble || e.sent.at >= e.pebble.at) ? asideOf(P, e) : null;
  if (aside) {
    const k =
      ease.inOutCubic(clamp((now - e.sent!.at) / 0.5, 0, 1)) *
      (1 - ease.inOutCubic(clamp((now - e.sent!.at - 2) / 2, 0, 1)));
    sx = lerp(sx, aside[0], k);
    sy = lerp(sy, aside[1], k);
    tight = 1 - 0.55 * k;
  }
  const [ox, oy] = orbitAt(P, tq);
  return [lerp(ex, sx + ox * tight, w), lerp(ey, sy + oy * tight, w)];
}

/**
 * A spine from where a head has been, head first: points a fixed length apart along the path it
 * swam, walked back through its past, so the body lies along the curve it took and never folds
 * where it slowed. Its tail swings with `beat`.
 */
function spineOf(
  head: (tq: number) => [number, number],
  t: number,
  len: number,
  half: number,
  beat: number,
): [number, number][] {
  const n = SPINE - 1,
    seg = len / n;
  const pts: [number, number][] = [head(t)];
  let prev = pts[0]!,
    tt = t,
    dt = 0.05,
    walked = 0;
  // Steps short enough to follow the curve: about a quarter of a segment each.
  while (pts.length <= n && tt > t - 40) {
    const q = head(tt - dt);
    const d = Math.hypot(q[0] - prev[0], q[1] - prev[1]);
    if (walked + d >= seg && d > 0) {
      const f = (seg - walked) / d;
      prev = [prev[0] + (q[0] - prev[0]) * f, prev[1] + (q[1] - prev[1]) * f];
      pts.push(prev);
      tt -= dt * f;
      walked = 0;
      continue;
    }
    walked += d;
    prev = q;
    tt -= dt;
    dt = clamp(dt * clamp((seg * 0.25) / Math.max(d, 1e-6), 0.5, 2), 0.004, 0.6);
  }
  // A head that has hardly moved in a long while: the rest of the body lies straight back.
  while (pts.length <= n) {
    const a = pts[pts.length - 1]!,
      b = pts[pts.length - 2] ?? [a[0] + 1, a[1]];
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      l = Math.hypot(dx, dy) || 1;
    pts.push([a[0] - (dx / l) * seg, a[1] - (dy / l) * seg]);
  }
  return pts.map((p, k) => {
    if (k === 0) return p;
    const a = pts[k - 1]!,
      dx = a[0] - p[0],
      dy = a[1] - p[1],
      l = Math.hypot(dx, dy) || 1;
    const w = Math.sin(beat - k * 0.42) * half * 0.34 * (k / n) ** 1.6;
    return [p[0] - (dy / l) * w, p[1] + (dx / l) * w];
  });
}

/** How deep Aski is: 0 at the surface, 1 out of sight. It sinks when it likes; called, it stays up. */
function depthAt(P: Pond, e: PondEvents, t: number): number {
  const r = P.r;
  const mood =
    0.5 +
    0.5 *
      (0.62 * Math.sin(t / (17 * (0.8 + 0.4 * r[26]!)) + r[27]! * TAU) +
        0.38 * Math.sin(t / (7.3 * (0.8 + 0.4 * r[28]!)) + r[29]! * TAU));
  return 0.9 * sstep(0.7, 0.86, mood) * (1 - calledAt(e, t));
}

/** Its blinks: now and then, a beat long. */
function blinkingAt(seed: number, t: number): boolean {
  const slot = Math.floor(t / 3.9);
  const age = t - slot * 3.9 - hash(seed, slot, 41) * 3;
  return age >= 0 && age < 0.13;
}

/** Eyes either side of a head, a little back from its tip. */
export function eyesOf(
  S: readonly [number, number][],
  len: number,
  half: number,
): [number, number][] {
  const [hx, hy] = S[0]!,
    [nx, ny] = S[2]!,
    l = Math.hypot(hx - nx, hy - ny) || 1,
    ux = (hx - nx) / l,
    uy = (hy - ny) / l;
  const bx = hx - ux * len * 0.08,
    by = hy - uy * len * 0.08,
    w = half * 0.58;
  return [
    [bx - uy * w, by + ux * w],
    [bx + uy * w, by - ux * w],
  ];
}

/** A line drawn from (ax, ay) to (bx, by): a fin or a lobe of the tail. */
export type Stroke = [number, number, number, number];

/**
 * A koi's fins and tail as strokes off its spine: a paddle either side behind the head, sculling
 * out of step, and a forked tail from the end of its body, which the body's swing carries.
 */
function strokesOf(
  S: readonly [number, number][],
  len: number,
  half: number,
  t: number,
  phase: number,
): Stroke[] {
  const unit = (x: number, y: number): [number, number] => {
    const l = Math.hypot(x, y) || 1;
    return [x / l, y / l];
  };
  const [a, b] = [S[4]!, S[5]!];
  const [fx, fy] = unit(a[0] - b[0], a[1] - b[1]);
  const root: [number, number] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const fins = [1, -1].map((side): Stroke => {
    const [nx, ny] = [-fy * side, fx * side];
    const sweep = 0.8 + 0.3 * Math.sin(t * 2.4 + phase + side * 1.3);
    const [dx, dy] = unit(
      nx * Math.cos(sweep) - fx * Math.sin(sweep),
      ny * Math.cos(sweep) - fy * Math.sin(sweep),
    );
    const [ax, ay] = [root[0] + nx * half * 0.8, root[1] + ny * half * 0.8];
    return [ax, ay, ax + dx * half * 0.85, ay + dy * half * 0.85];
  });
  const end = S.length - 1;
  const base = S[end - 2]!;
  const [bx, by] = unit(S[end]![0] - S[end - 3]![0], S[end]![1] - S[end - 3]![1]);
  const lobes = [0.42, -0.42].map((turn): Stroke => {
    const [dx, dy] = [
      bx * Math.cos(turn) - by * Math.sin(turn),
      bx * Math.sin(turn) + by * Math.cos(turn),
    ];
    return [base[0], base[1], base[0] + dx * len * 0.22, base[1] + dy * len * 0.22];
  });
  return [...fins, ...lobes];
}

// ── The words, and the Cell they become ──────────────────────────────────────

/** The line that falls: the message's first words, as many as fit, one printable character a cell. */
function lineOf(words: string): string[] {
  const printable = [...words.replace(/\s+/g, " ").trim()].filter((ch) => ch >= " " && ch <= "~");
  if (printable.length <= 18) return printable;
  const cut = printable.lastIndexOf(" ", 18);
  return printable.slice(0, cut > 6 ? cut : 18);
}

/** The new Cell's word: the message's first, short enough to be a fish. */
export function wordOf(words: string): string {
  const word = (words.match(/[A-Za-z0-9]+/)?.[0] ?? "").slice(0, 8);
  return word.length >= 2 ? word : "cell";
}

/** Where the Cell heads as it leaves: straight away from Aski. */
function leavingOf(P: Pond, e: PondEvents, spot: [number, number]): [number, number] {
  const [ax, ay] = asideOf(P, e) ?? [P.cx, P.cy];
  let dx = spot[0] - ax,
    dy = spot[1] - ay;
  const l = Math.hypot(dx, dy);
  if (l < 1e-3) [dx, dy] = [1, -0.35];
  else [dx, dy] = [dx / l, dy / l];
  if (Math.abs(dx) < 0.3) dx = spot[0] < P.cx ? 0.9 : -0.9;
  const m = Math.hypot(dx, dy - 0.3);
  return [dx / m, (dy - 0.3) / m];
}

interface Cell {
  readonly spine: [number, number][];
  readonly strokes: Stroke[];
  readonly half: number;
  readonly depth: number;
  /** How much of it has formed, 0 to 1. */
  readonly formed: number;
  readonly word: string;
}

function cellAt(P: Pond, e: PondEvents, t: number): Cell | null {
  const s = e.sent;
  if (!s || t < s.at + SEND.gather - 0.18 || t > s.at + SEND.leave + 0.4) return null;
  const spot: [number, number] = [s.spot[0] * P.W, s.spot[1] * P.H];
  const born = s.at + SEND.gather;
  const [dx, dy] = leavingOf(P, e, spot);
  const len = P.len * 0.7,
    half = P.half * 0.75;
  // It holds a moment as it forms, then darts: an ease-in run, bending a little as it goes.
  const head = (tq: number): [number, number] => {
    const u = Math.max(0, tq - born);
    const run = len * 0.5 + (34 * u * u + 3 * u) * P.scale;
    const bend = 0.5 * Math.sin(u * 2.2);
    const cx = dx * Math.cos(bend) - dy * Math.sin(bend),
      cy = dx * Math.sin(bend) + dy * Math.cos(bend);
    return tq < born
      ? [
          spot[0] + dx * (len * 0.5 + (tq - born) * 6 * P.scale),
          spot[1] + dy * (len * 0.5 + (tq - born) * 6 * P.scale),
        ]
      : [spot[0] + cx * run, spot[1] + cy * run];
  };
  const spine = spineOf(head, t, len, half, t * 11);
  return {
    spine,
    strokes: strokesOf(spine, len, half, t * 1.6, 2),
    half,
    depth: sstep(born + 0.45, s.at + SEND.leave + 0.2, t),
    formed: sstep(born - 0.18, born + 0.06, t),
    word: wordOf(s.words),
  };
}

/** The sent line: falling onto the spot, then sinking and gathering into the Cell as it forms. */
function letters(P: Pond, e: PondEvents, t: number, cell: Cell | null): Mark[] {
  const s = e.sent;
  if (!s || t < s.at || t > s.at + SEND.gather + 0.1) return [];
  const line = lineOf(s.words),
    mid = (line.length - 1) / 2,
    spotX = s.spot[0] * P.W,
    spotY = s.spot[1] * P.H,
    from = -P.aspect;
  const g = (2 * (spotY - from)) / SEND.fall ** 2;
  const lands = s.at + SEND.fall;
  return line.flatMap((ch, k): Mark[] => {
    if (ch === " ") return [];
    const x0 = spotX + (k - mid);
    if (t < lands)
      return [{ x: x0, y: from + 0.5 * g * (t - s.at) ** 2, ch, tone: TONE.ink, ink: 1, under: 0 }];
    // In the water: they drift toward the Cell's body, each to its place along it.
    const u = ease.inOutCubic(clamp((t - lands) / (SEND.gather - SEND.fall), 0, 1));
    const target = cell?.spine[Math.round((k / Math.max(1, line.length - 1)) * (SPINE - 1))] ?? [
      spotX,
      spotY,
    ];
    const swirl = Math.sin(u * Math.PI) * (k - mid) * 0.35;
    return [
      {
        x: lerp(x0, target[0], u) + swirl,
        y: lerp(spotY, target[1], u) - swirl * 0.4,
        ch,
        tone: TONE.ink,
        ink: 1 - (cell?.formed ?? 0),
        under: 0.25 + 0.3 * u,
      },
    ];
  });
}

// ── The pond's own life ──────────────────────────────────────────────────────

/** A shower now and then, and one when it is called for: 0 most of the time, up to 1 for a while. */
function rainAt(P: Pond, e: PondEvents, t: number): number {
  const n =
    0.5 +
    0.5 *
      (0.6 * Math.sin(t / (41 * (0.8 + 0.4 * P.r[30]!)) + P.r[31]! * TAU) +
        0.4 * Math.sin(t / 13.7 + P.r[2]! * TAU));
  const called =
    e.rain === null ? 0 : sstep(e.rain, e.rain + 1.2, t) * (1 - sstep(e.rain + 9, e.rain + 13, t));
  return Math.max(sstep(0.84, 0.96, n), called);
}

/** The paper boat: how long it takes to cross, and its three rows, bow to the right. */
const BOAT = { crossing: 26, rows: ["   /\\", "  /__\\", "\\______/"] } as const;

/** Where the paper boat is at t, in cell widths, and how much of it shows; null with none on the water. */
export function boatAt(
  P: Pond,
  e: PondEvents,
  t: number,
): readonly [number, number, number] | null {
  if (e.boat === null) return null;
  const u = (t - e.boat) / BOAT.crossing;
  if (u < 0 || u > 1) return null;
  return [
    P.cx + P.rx * 0.82 * (2 * u - 1),
    P.cy - P.ry * 0.12 + Math.sin(t * 0.9) * P.aspect * 0.35 + Math.sin(u * Math.PI) * P.ry * 0.1,
    sstep(0, 0.08, u) * (1 - sstep(0.92, 1, u)),
  ];
}

/** The boat as characters, its hull's middle on its place, bobbing a row with the water. */
function boat(P: Pond, e: PondEvents, t: number): Mark[] {
  const at = boatAt(P, e, t);
  if (!at) return [];
  const wide = BOAT.rows[2].length;
  return BOAT.rows.flatMap((row, r) =>
    [...row].flatMap((ch, k): Mark[] =>
      ch === " "
        ? []
        : [
            {
              x: Math.floor(at[0]) - wide / 2 + k + 0.5,
              y: (Math.floor(at[1] / P.aspect) + r - 2 + 0.5) * P.aspect,
              ch,
              tone: TONE.ink,
              ink: 0.9 * at[2],
              under: 0,
            },
          ],
    ),
  );
}

/** A skipped stone in the air between two touches of the water. */
function stone(P: Pond, e: PondEvents, t: number): Mark[] {
  for (let k = 0; k + 1 < e.stone.length; k++) {
    const [a, b] = [e.stone[k]!, e.stone[k + 1]!];
    if (t < a.at || t >= b.at) continue;
    const u = (t - a.at) / (b.at - a.at);
    return [
      {
        x: lerp(a.spot[0], b.spot[0], u) * P.W,
        y: lerp(a.spot[1], b.spot[1], u) * P.H - Math.sin(u * Math.PI) * P.aspect * 0.8,
        ch: "o",
        tone: TONE.ink,
        ink: 0.85,
        under: 0,
      },
    ];
  }
  return [];
}

/** Petals drifting across on the surface, each from where it fell. */
function petals(P: Pond, t: number): Mark[] {
  const marks: Mark[] = [];
  for (let k = 0; k < 3; k++) {
    const period = 24 + 16 * hash(P.seed, k, 51),
      n = Math.floor((t - k * 7) / period);
    for (const m of [n - 1, n]) {
      if (hash(P.seed, k * 97 + m, 52) > 0.62) continue;
      const t0 = m * period + k * 7 + hash(P.seed, k * 97 + m, 53) * period * 0.4,
        age = t - t0;
      if (age < 0 || age > 22) continue;
      const a = hash(P.seed, k * 97 + m, 54) * TAU,
        dir = a + Math.PI + (hash(P.seed, k * 97 + m, 55) - 0.5) * 1.2;
      const x0 = P.cx + P.rx * 0.7 * Math.cos(a),
        y0 = P.cy + P.ry * 0.7 * Math.sin(a);
      const speed = (1.4 + hash(P.seed, k * 97 + m, 56)) * P.scale;
      const sway = Math.sin(age * 0.9 + k) * 1.2 * P.scale;
      const x = x0 + Math.cos(dir) * speed * age - Math.sin(dir) * sway,
        y = y0 + Math.sin(dir) * speed * age * 0.6 + Math.cos(dir) * sway;
      const turn = Math.floor(age * 1.3 + k) % 4;
      marks.push({
        x,
        y,
        ch: "'`,."[turn]!,
        tone: TONE.blossom,
        ink: Math.min(sstep(0, 0.4, age), 1 - sstep(19, 22, age)) * 0.95,
        under: 0,
      });
    }
  }
  return marks;
}

/** When the frog's visit is: its start, how long it sits, and on which pad; null if it stays away. */
function frogVisit(P: Pond, t: number): { t0: number; sit: number; pad: number } | null {
  const period = 70;
  for (const n of [Math.floor(t / period) - 1, Math.floor(t / period)]) {
    if (hash(P.seed, n, 61) > 0.72) continue;
    const t0 = n * period + 6 + hash(P.seed, n, 62) * 40,
      sit = 7 + hash(P.seed, n, 63) * 9;
    if (t >= t0 && t <= t0 + sit + 3.2)
      return { t0, sit, pad: Math.floor(hash(P.seed, n, 64) * P.pads.length) };
  }
  return null;
}

/** The frog: it hops onto a pad, sits and blinks and now and then croaks, then jumps in. */
function frog(
  P: Pond,
  t: number,
): { marks: Mark[]; splash: readonly [number, number, number] | null } {
  const visit = frogVisit(P, t);
  if (!visit || P.pads.length === 0) return { marks: [], splash: null };
  const [px, py, pr] = P.pads[visit.pad]!;
  const age = t - visit.t0;
  // From the shore side onto the pad; off toward the middle into the water.
  const out = Math.atan2(py - P.cy, px - P.cx);
  const fromX = px + Math.cos(out) * pr * 3.2,
    fromY = py + Math.sin(out) * pr * 1.6;
  const toX = px - Math.cos(out) * pr * 3,
    toY = py - Math.sin(out) * pr * 1.4;
  const hop = 0.55,
    leap = 0.6;
  const marks: Mark[] = [];
  const at = (x: number, y: number, rows: readonly string[], ink: number) =>
    rows.forEach((row, j) =>
      [...row].forEach((ch, i) => {
        if (ch !== " ")
          marks.push({
            x: x + (i - (row.length - 1) / 2),
            y: y + (j - rows.length + 1) * P.aspect,
            ch,
            tone: ch === "o" || ch === "-" ? TONE.pale : TONE.leaf,
            ink,
            under: 0,
          });
      }),
    );
  const sitEnd = hop + visit.sit;
  if (age < hop) {
    const u = age / hop;
    at(lerp(fromX, px, u), lerp(fromY, py, u) - Math.sin(u * Math.PI) * 2.2 * P.aspect, ["<o>"], u);
  } else if (age < sitEnd) {
    const blink = hash(P.seed, Math.floor(age / 2.3), 65) < 0.45 && age % 2.3 < 0.16;
    const croak = Math.floor(age / 3.1) % 3 === 1 && age % 3.1 < 0.5;
    at(px, py + P.aspect * 0.5, [blink ? " - - " : " o o ", croak ? "(.O.)" : "(._.)"], 1);
  } else if (age < sitEnd + leap) {
    const u = (age - sitEnd) / leap;
    at(lerp(px, toX, u), lerp(py, toY, u) - Math.sin(u * Math.PI) * 2.6 * P.aspect, ["<o>"], 1);
  } else {
    // Under the water, swimming off, fading.
    const u = (age - sitEnd - leap) / 2.6;
    if (u < 1)
      marks.push({
        x: toX - Math.cos(out) * u * 6 * P.scale,
        y: toY - Math.sin(out) * u * 3 * P.scale,
        ch: "*",
        tone: TONE.leaf,
        ink: 0.6 * (1 - u),
        under: 0.6,
      });
  }
  return { marks, splash: age >= sitEnd + leap ? [toX, toY, visit.t0 + sitEnd + leap] : null };
}

/** Fireflies over the water at night, each wandering and glowing in its own time. */
function fireflies(P: Pond, t: number, night: number): Mark[] {
  if (night <= 0.05) return [];
  return Array.from({ length: 6 }, (_, k): Mark => {
    const a = hash(P.seed, k, 71) * TAU,
      b = hash(P.seed, k, 72) * TAU,
      s = 0.7 + 0.6 * hash(P.seed, k, 73);
    const x = P.cx + P.rx * 0.8 * Math.sin(t / (9 * s) + a) * Math.cos(t / (23 * s) + b);
    const y = P.cy + P.ry * 0.75 * Math.sin(t / (7 * s) + b);
    const glow = sstep(0.3, 0.9, Math.sin(t * (0.7 + 0.5 * s) + a * 3) * 0.5 + 0.5);
    return {
      x,
      y,
      ch: glow > 0.7 ? "+" : ".",
      tone: TONE.glow,
      ink: night * (0.25 + 0.75 * glow),
      under: 0,
    };
  });
}

// ── Rings ────────────────────────────────────────────────────────────────────

/** x, y (cell widths), when, how strong. */
export type Ring = readonly [number, number, number, number];
/** How strong a key's bubble is, and how often a swimming koi lays its wake. */
export const KEY_RING = 0.32;
export const WAKE_BEAT = 0.3;

function ringsAt(
  P: Pond,
  e: PondEvents,
  t: number,
  splash: readonly [number, number, number] | null,
): { readonly rings: Ring[]; readonly world: Ring[] } {
  const rings: Ring[] = [];
  const live = (t0: number) => t >= t0 && t - t0 <= RING_LIFE;
  // What the person did first, as it matters most when the array is full.
  const s = e.sent;
  if (s) {
    const lands = s.at + SEND.fall,
      x = s.spot[0] * P.W,
      y = s.spot[1] * P.H;
    if (live(lands)) rings.push([x, y, lands, 1.25]);
    if (live(lands + 0.22)) rings.push([x, y, lands + 0.22, 0.6]);
    const line = lineOf(s.words),
      mid = (line.length - 1) / 2;
    line.forEach((ch, k) => {
      if (ch !== " " && k % 2 === 0 && live(lands)) rings.push([x + (k - mid), y, lands, 0.22]);
    });
  }
  if (e.pebble && live(e.pebble.at))
    rings.push([e.pebble.spot[0] * P.W, e.pebble.spot[1] * P.H, e.pebble.at, 1]);
  // A skipped stone's touches, each fainter; its last is the pebble's own ring.
  e.stone.slice(0, -1).forEach((hop, k) => {
    if (live(hop.at)) rings.push([hop.spot[0] * P.W, hop.spot[1] * P.H, hop.at, 0.44 - 0.05 * k]);
  });
  // The boat's wake, a faint ring off its stern now and then.
  if (e.boat !== null)
    for (let n = Math.floor((t - RING_LIFE) / 0.9); n <= Math.floor(t / 0.9); n++) {
      const at = boatAt(P, e, n * 0.9);
      if (at && at[2] > 0.5 && live(n * 0.9)) rings.push([at[0] - 4, at[1], n * 0.9, 0.16]);
    }
  if (splash && live(splash[2])) rings.push([splash[0], splash[1], splash[2], 0.9]);
  // Drops from nowhere, more of them in a shower.
  const SLOT = 1.1;
  for (let n = Math.floor((t - RING_LIFE) / SLOT); n <= Math.floor(t / SLOT); n++) {
    const t0 = (n + hash(P.seed, n, 92)) * SLOT;
    if (hash(P.seed, n, 91) > 0.12 + 0.8 * rainAt(P, e, t0)) continue;
    const a = hash(P.seed, n, 93) * TAU,
      r = Math.sqrt(hash(P.seed, n, 94)) * 0.8;
    if (live(t0))
      rings.push([
        P.cx + P.rx * r * Math.cos(a),
        P.cy + P.ry * r * Math.sin(a),
        t0,
        0.45 + 0.2 * hash(P.seed, n, 95),
      ]);
  }
  // A shower called for: small drops all over, each gone in a moment.
  if (e.rain !== null) {
    const DROP = 0.22;
    for (let n = Math.floor((t - 1) / DROP); n <= Math.floor(t / DROP); n++) {
      const t0 = (n + hash(P.seed, n, 96)) * DROP;
      if (t0 > t || t - t0 > 1 || hash(P.seed, n, 97) > rainAt(P, e, t0)) continue;
      const a = hash(P.seed, n, 98) * TAU,
        r = Math.sqrt(hash(P.seed, n, 99)) * 0.9;
      rings.push([P.cx + P.rx * r * Math.cos(a), P.cy + P.ry * r * Math.sin(a), t0, 0.34]);
    }
  }
  // The rest are Aski's own, where this swim has it: a bubble at its mouth for each key, its wake,
  // and now and then a kiss at the surface.
  const world = rings.slice(0, MAX_RINGS);
  for (const k of e.keys)
    if (live(k)) {
      const [x, y] = headAt(P, e, k, k);
      rings.push([x, y, k, KEY_RING]);
    }
  const BEAT = WAKE_BEAT;
  for (let k = Math.floor(t / BEAT); k >= Math.floor((t - 1.8) / BEAT); k--) {
    const t0 = k * BEAT;
    if (t0 > t || depthAt(P, e, t0) > 0.3) continue;
    const [x, y] = headAt(P, e, t0, t0);
    const kiss = hash(P.seed, k, 81) < 0.03;
    rings.push([x, y, t0, kiss ? 0.7 : 0.15]);
  }
  return { rings: rings.slice(0, MAX_RINGS), world };
}

// ── The frame ────────────────────────────────────────────────────────────────

/** Everything the shader needs for one frame. */
export interface PondFrame {
  readonly pond: Pond;
  readonly night: number;
  readonly aski: {
    readonly spine: [number, number][];
    readonly strokes: Stroke[];
    readonly half: number;
    readonly depth: number;
    readonly eyes: [number, number][];
    readonly blink: boolean;
  };
  readonly cell: Cell | null;
  readonly marks: readonly Mark[];
  readonly rings: readonly Ring[];
  /** The rings Aski didn't lay: pebbles, drops, words, a frog. */
  readonly world: readonly Ring[];
}

export function pondFrame(t: number, stage: PondStage, e: PondEvents, visit: Visit): PondFrame {
  const P = pondOf(stage, visit.seed);
  const tau = swimTime(P, t);
  const spine = spineOf((tq) => headAt(P, e, tq, t), t, P.len, P.half, tau * 6.5);
  const cell = cellAt(P, e, t);
  const night = nightOf(visit.hour);
  const visitor = frog(P, t);
  return {
    pond: P,
    night,
    aski: {
      spine,
      half: P.half,
      depth: depthAt(P, e, t),
      eyes: eyesOf(spine, P.len, P.half),
      strokes: strokesOf(spine, P.len, P.half, swimTime(P, t), P.r[30]! * TAU),
      blink: blinkingAt(P.seed, t),
    },
    cell,
    marks: [
      ...letters(P, e, t, cell),
      ...boat(P, e, t),
      ...stone(P, e, t),
      ...visitor.marks,
      ...petals(P, t),
      ...fireflies(P, t, night),
    ].slice(0, MAX_MARKS),
    ...ringsAt(P, e, t, visitor.splash),
  };
}
