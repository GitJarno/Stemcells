// What moves by the fire, from the time, the visit's seed and what the person did, and nothing
// else, so any moment can be drawn again and tested. The fire never flickers the same way twice;
// sent words rise from it as sparks and settle as stars, and every casual chat before this one is a
// star already in the sky, in the same place each visit.

import { EYES, LOBES } from "../../aski/canon.ts";
import { clamp, ease, hash, lerp, sstep } from "../../aski/math.ts";

/** A place on the stage, in cell widths from its top left (y down). */
export type Spot = readonly [number, number];

export interface FireEvents {
  /** Words in the field: 1 while there are, easing from `from` at `at`. */
  readonly writing: { readonly from: number; readonly to: number; readonly at: number };
  /** The latest keys, newest last: each a crackle. */
  readonly keys: readonly number[];
  /** The last tap: on Aski, or a poke at the fire. */
  readonly poke: { readonly at: number; readonly aski: boolean } | null;
  /** What was sent, oldest first: each line's words become stars. */
  readonly sent: readonly { readonly at: number; readonly words: string }[];
  /** When a wish was made (a star falls), and when a mug was set on the seat. */
  readonly wish: number | null;
  readonly mug: number | null;
}

export const NO_EVENTS: FireEvents = {
  writing: { from: 0, to: 0, at: 0 },
  keys: [],
  poke: null,
  sent: [],
  wish: null,
  mug: null,
};

/** The stage: whole cells, and a cell's height over its width as it shows. */
export interface FireStage {
  readonly cols: number;
  readonly rows: number;
  readonly aspect: number;
}

const TAU = Math.PI * 2;
/** How long Aski takes to turn to the person when they write. */
const TURN = 0.5;
/** The shader's arrays. */
export const MAX_MARKS = 72;
export const STONES = 4;
/** The stars of chats before this one: as many as the sky holds. */
export const MAX_PAST = 24;

/** A send, in seconds from it: the words line up over the fire, catch from the middle, rise. */
const SEND = { lined: 0.26, catches: 0.3, spread: 0.14, sparks: 0.12, settles: 1.5 } as const;

/** The colours a mark can wear; the shader's palette. */
export const TONE = { ink: 0, gold: 1, hot: 2, flame: 3, ember: 4, star: 5, warm: 6 } as const;
type Tone = (typeof TONE)[keyof typeof TONE];

/** One character placed by hand: a spark, a letter, a star. */
export interface Mark {
  readonly x: number;
  readonly y: number;
  readonly ch: string;
  readonly tone: Tone;
  readonly ink: number;
}

// ── Events ───────────────────────────────────────────────────────────────────

const writingAt = (e: FireEvents, t: number): number =>
  lerp(e.writing.from, e.writing.to, ease.inOutCubic(clamp((t - e.writing.at) / TURN, 0, 1)));

/** Words in the field come or go at t. */
export function writes(e: FireEvents, t: number, on: boolean): FireEvents {
  const to = on ? 1 : 0;
  if (e.writing.to === to) return e;
  return { ...e, writing: { from: writingAt(e, t), to, at: t } };
}

/** A key at t: a crackle, at most one a beat. */
export function types(e: FireEvents, t: number): FireEvents {
  const last = e.keys.at(-1);
  if (last !== undefined && t - last < 0.12) return e;
  return { ...e, keys: [...e.keys.filter((k) => t - k < 2), t] };
}

/** A tap at t: on Aski it squashes and blinks; anywhere else it pokes the fire. */
export function pokes(e: FireEvents, t: number, aski: boolean): FireEvents {
  return { ...e, poke: { at: t, aski } };
}

/** A wish at t: a star falls for it. */
export function wishes(e: FireEvents, t: number): FireEvents {
  return { ...e, wish: t };
}

/** A mug is set on the empty seat at t, and stays. */
export function pours(e: FireEvents, t: number): FireEvents {
  return e.mug === null ? { ...e, mug: t } : e;
}

/** Words are sent at t. */
export function sends(e: FireEvents, t: number, words: string): FireEvents {
  return { ...e, sent: [...e.sent.slice(-2), { at: t, words }] };
}

// ── The fireside of a stage ──────────────────────────────────────────────────

export interface Fireside {
  readonly W: number;
  readonly H: number;
  readonly aspect: number;
  /** The scene's measure: the fire, Aski and the seat are sized by it, the sky takes the rest. */
  readonly u: number;
  readonly ground: number;
  /** The flame's foot, and its height at an even burn. */
  readonly fire: Spot;
  readonly flame: number;
  /** Aski's ground point and its canon's scale. */
  readonly aski: { readonly x: number; readonly y: number; readonly s: number };
  /** The empty seat, a log: its ends, its height and its radius. */
  readonly seat: readonly [number, number, number, number];
  /** The fire's two crossed logs, end to end, and their radius. */
  readonly logs: readonly (readonly [number, number, number, number])[];
  readonly logR: number;
  /** The stones round the fire: middle and radii. */
  readonly stones: readonly (readonly [number, number, number, number])[];
}

const stages = new Map<string, Fireside>();

export function firesideOf(stage: FireStage): Fireside {
  const key = `${stage.cols}:${stage.rows}:${stage.aspect.toFixed(3)}`;
  const known = stages.get(key);
  if (known) return known;
  const W = stage.cols,
    H = stage.rows * stage.aspect;
  const u = Math.min(H * 1.15, W / 1.65);
  // High enough that the stones and the lit ground end in clear air above the headline (`stage.ts`).
  const ground = H * 0.78;
  const fx = W / 2;
  const logR = u * 0.028;
  const ring = { rx: u * 0.27, ry: u * 0.06 };
  const F: Fireside = {
    W,
    H,
    aspect: stage.aspect,
    u,
    ground,
    fire: [fx, ground - u * 0.035],
    flame: Math.min(u * 0.38, H * 0.42),
    aski: { x: fx + u * 0.56, y: ground + u * 0.02, s: (u * 0.38) / 224 },
    seat: [fx - u * 0.74, ground - u * 0.045, fx - u * 0.38, u * 0.05],
    logs: [
      [fx - u * 0.19, ground - u * 0.01, fx + u * 0.12, ground - u * 0.07],
      [fx + u * 0.19, ground - u * 0.005, fx - u * 0.11, ground - u * 0.065],
    ],
    logR,
    stones: Array.from({ length: STONES }, (_, k) => {
      // Two each side, none in front: the fire's foot stays clear.
      const a = Math.PI * [0.02, 0.24, 0.76, 0.98][k]!;
      const big = k === 1 || k === 2 ? 1.12 : 1;
      return [
        fx + Math.cos(a) * ring.rx,
        ground + Math.sin(a) * ring.ry,
        u * 0.05 * big,
        u * 0.04 * big,
      ] as const;
    }),
  };
  stages.set(key, F);
  return F;
}

// ── The fire ─────────────────────────────────────────────────────────────────

/** A slow wind, -1 to 1: three breaths of unrelated paces, never in step, so never a loop. */
function windAt(seed: number, t: number): number {
  const p = (k: number) => hash(seed, 70 + k) * TAU;
  return (
    0.5 * Math.sin(t / 5.3 + p(0)) +
    0.3 * Math.sin(t / 2.17 + p(1)) +
    0.2 * Math.sin(t / 11.9 + p(2))
  );
}

/** A log settling, now and then: when, within a stretch of 19 seconds, if at all. */
function settlingAt(seed: number, t: number): number | null {
  const slot = Math.floor(t / 19);
  if (hash(seed, slot, 81) > 0.55) return null;
  const at = slot * 19 + 2 + hash(seed, slot, 82) * 15;
  return t >= at ? at : null;
}

const bump = (age: number, rise: number, fall: number): number =>
  age < 0 ? 0 : age < rise ? ease.outCubic(age / rise) : Math.exp(-(age - rise) / fall);

/** When a sent line catches: its middle letter, then out from it. */
const catchesAt = (sentAt: number) => sentAt + SEND.catches;

/** How high the fire burns at t, about 1: its own breath, the person's words, a poke, a feed. */
export function levelAt(seed: number, e: FireEvents, t: number): number {
  const p = (k: number) => hash(seed, 60 + k) * TAU;
  const breath =
    0.06 * Math.sin(t * 0.91 + p(0)) +
    0.04 * Math.sin(t * 2.33 + p(1)) +
    0.03 * Math.sin(t * 0.37 + p(2));
  const crackle = e.keys.reduce((sum, k) => sum + 0.04 * bump(t - k, 0.04, 0.22), 0);
  const poke = e.poke && !e.poke.aski ? 0.32 * bump(t - e.poke.at, 0.08, 0.9) : 0;
  const fed = e.sent.reduce((sum, s) => sum + 0.3 * bump(t - catchesAt(s.at), 0.1, 0.9), 0);
  const settle = settlingAt(seed, t);
  const settled = settle === null ? 0 : 0.2 * bump(t - settle, 0.06, 0.7);
  return 1 + breath + 0.1 * writingAt(e, t) + crackle + poke + fed + settled;
}

/** The fire's light on everything near: its level, flickering fast. */
function glowAt(seed: number, level: number, t: number): number {
  const p = (k: number) => hash(seed, 90 + k) * TAU;
  const flicker =
    (Math.sin(t * 13.1 + p(0)) +
      Math.sin(t * 7.37 + p(1)) * 0.8 +
      Math.sin(t * 21.7 + p(2)) * 0.5) /
    2.3;
  return level * (0.92 + 0.08 * flicker);
}

// ── Sparks ───────────────────────────────────────────────────────────────────

/** A spark's look by how far through its life it is: a point of fire, cooling to a speck. */
function sparkOf(x: number, y: number, life: number, ink: number): Mark {
  const ch = life < 0.3 ? "*" : life < 0.65 ? "'" : ".";
  const tone = life < 0.25 ? TONE.hot : life < 0.6 ? TONE.flame : TONE.ember;
  return { x, y, ch, tone, ink: ink * (1 - sstep(0.7, 1, life)) };
}

/** The fire's own sparks: slots that each fire on their own paces, more as it burns higher. */
function sparks(F: Fireside, seed: number, t: number, level: number, wind: number): Mark[] {
  const out: Mark[] = [];
  for (let i = 0; i < 12; i++) {
    const period = 1.3 + 2.2 * hash(seed, i, 1);
    const shifted = t + hash(seed, i, 2) * period;
    const n = Math.floor(shifted / period);
    const age = shifted - n * period;
    const life = 0.8 + 1.2 * hash(seed, i, n * 7 + 3);
    if (age > life || hash(seed, i, n * 7 + 4) > 0.42 * level) continue;
    const x0 = F.fire[0] + (hash(seed, i, n * 7 + 5) - 0.5) * F.u * 0.16;
    const y0 = F.fire[1] - F.flame * (0.3 + 0.35 * hash(seed, i, n * 7 + 6));
    const rise = F.u * (0.3 + 0.35 * hash(seed, i, n * 7 + 8));
    const k = age / life;
    out.push(
      sparkOf(
        x0 + wind * F.u * 0.22 * age + F.u * 0.025 * Math.sin(age * (4 + 3 * hash(seed, i, n)) + i),
        y0 - rise * age * (1 - 0.3 * k),
        k,
        0.95,
      ),
    );
  }
  return out;
}

/** Sprays of sparks: a crackle for each key, a shower for a poke or a settling log. */
function bursts(F: Fireside, seed: number, e: FireEvents, t: number, wind: number): Mark[] {
  const out: Mark[] = [];
  const spray = (at: number, count: number, salt: number, power: number) => {
    for (let j = 0; j < count; j++) {
      const h = (k: number) => hash(seed, Math.floor(at * 1000) + j, salt + k);
      const life = (0.5 + 0.7 * h(0)) * power;
      const age = t - at;
      if (age < 0 || age > life) continue;
      const vx = (h(1) - 0.5) * F.u * 0.9 * power,
        vy = F.u * (0.45 + 0.55 * h(2)) * power;
      const x = F.fire[0] + (h(3) - 0.5) * F.u * 0.2 + vx * age + wind * F.u * 0.2 * age * age;
      const y = F.fire[1] - F.flame * 0.15 - vy * age + F.u * 0.35 * age * age;
      out.push(sparkOf(x, y, age / life, 1));
    }
  };
  for (const k of e.keys) spray(k, 2, 10, 0.7);
  if (e.poke && !e.poke.aski) spray(e.poke.at, 9, 20, 1.1);
  const settle = settlingAt(seed, t);
  if (settle !== null) spray(settle, 6, 30, 1);
  return out;
}

// ── The sky ──────────────────────────────────────────────────────────────────

/** Whether a spot is sky: above the ground and clear of the fire, Aski and the seat. */
export function isSky(F: Fireside, x: number, y: number): boolean {
  if (y > F.ground - F.u * 0.2) return false;
  const dx = (x - F.fire[0]) / (F.u * 0.98),
    dy = (y - F.ground) / (F.u * 0.6);
  return dx * dx + dy * dy > 1;
}

/** A star's place by its number: the same each visit, so the sky of past chats stays put. */
function starSpot(F: Fireside, k: number): Spot {
  for (let tries = 0; tries < 24; tries++) {
    const x = F.W * (0.04 + 0.92 * hash(9157, k, tries)),
      y = F.H * (0.06 + 0.6 * hash(9157, k, tries + 50));
    if (isSky(F, x, y)) return [x, y];
  }
  return [F.W * (0.06 + 0.88 * hash(9157, k, 99)), F.H * 0.08];
}

const twinkle = (k: number, t: number) =>
  0.75 + 0.25 * Math.sin(t * (0.6 + 0.9 * hash(5, k)) + hash(6, k) * TAU);

/** The chats before this one, a star each, warm. */
function pastStars(F: Fireside, past: number, t: number): Mark[] {
  return Array.from({ length: Math.min(past, MAX_PAST) }, (_, k) => {
    const [x, y] = starSpot(F, k);
    return { x, y, ch: hash(7, k) < 0.4 ? "+" : "*", tone: TONE.warm, ink: 0.7 * twinkle(k, t) };
  });
}

/**
 * A shooting star now and then, and one for a wish: a streak across the high sky, gone in a
 * breath. `slot` is the star's own number, which says where it falls and which way.
 */
function shootingStar(F: Fireside, seed: number, e: FireEvents, t: number): Mark[] {
  const now = Math.floor(t / 29);
  const own = hash(seed, now, 51) > 0.5 ? null : now * 29 + 3 + hash(seed, now, 52) * 22;
  const wished = e.wish !== null && t - e.wish < 0.9 ? e.wish + 0.15 : null;
  const [at, slot] = wished !== null ? [wished, Math.floor(wished * 7)] : [own, now];
  if (at === null) return [];
  const age = t - at;
  if (age < 0 || age > 0.7) return [];
  const way = hash(seed, slot, 53) < 0.5 ? 1 : -1;
  const x0 = F.W * (way > 0 ? 0.1 + 0.3 * hash(seed, slot, 54) : 0.6 + 0.3 * hash(seed, slot, 54)),
    y0 = F.H * (0.05 + 0.15 * hash(seed, slot, 55));
  const k = age / 0.7;
  const out: Mark[] = [];
  for (let j = 0; j < 5; j++) {
    const back = k * F.u * 0.9 - j * 1.1;
    if (back < 0) continue;
    const x = x0 + way * back,
      y = y0 + back * 0.32;
    if (!isSky(F, x, y)) continue;
    out.push({
      x,
      y,
      ch: j === 0 ? "*" : way > 0 ? "`" : "'",
      tone: TONE.star,
      ink: (1 - j / 5) * Math.sin(k * Math.PI),
    });
  }
  return out;
}

/** A mug on the empty seat, its steam going up in two turns. */
function mug(F: Fireside, e: FireEvents, t: number): Mark[] {
  if (e.mug === null || t < e.mug) return [];
  const ink = sstep(e.mug, e.mug + 0.5, t);
  const x = Math.floor((F.seat[0] + F.seat[2]) / 2 - 2) + 0.5,
    row = Math.floor((F.seat[1] - F.seat[3]) / F.aspect) - 1;
  const at = (dx: number, dy: number, ch: string, how: number, tone: Mark["tone"]): Mark => ({
    x: x + dx,
    y: (row + dy + 0.5) * F.aspect,
    ch,
    tone,
    ink: ink * how,
  });
  const turn = Math.floor(t * 1.4) % 2 === 0;
  return [
    at(0, 0, "[", 0.85, TONE.ink),
    at(1, 0, "_", 0.85, TONE.ink),
    at(2, 0, "]", 0.85, TONE.ink),
    at(3, 0, ")", 0.7, TONE.ink),
    at(turn ? 1 : 0, -1, turn ? ")" : "(", 0.3, TONE.ink),
    at(turn ? 0 : 1, -2, turn ? "(" : ")", 0.18, TONE.ink),
  ];
}

// ── The words sent ───────────────────────────────────────────────────────────

/** The line that rises: the message's first words, as many as fit, one printable character a cell. */
function lineOf(words: string): string[] {
  const printable = [...words.replace(/\s+/g, " ").trim()].filter((ch) => ch >= " " && ch <= "~");
  if (printable.length <= 22) return printable;
  const cut = printable.lastIndexOf(" ", 22);
  return printable.slice(0, cut > 8 ? cut : 22);
}

/**
 * A sent line: up from the bar into a line over the fire, catching from its middle out; each letter
 * a spark that rises and gathers with the others into one new star, the chat's own, where it will
 * be on every visit after.
 */
function sentLine(
  F: Fireside,
  sent: { readonly at: number; readonly words: string },
  star: Spot,
  t: number,
  wind: number,
): Mark[] {
  const age = t - sent.at;
  if (age < 0) return [];
  const line = lineOf(sent.words);
  const mid = (line.length - 1) / 2;
  const lineY = F.fire[1] - F.flame * 1.08;
  const letters = line.flatMap((ch, k): Mark[] => {
    if (ch === " ") return [];
    const out = Math.abs(k - mid) / Math.max(1, mid);
    const x0 = F.fire[0] + (k - mid);
    // Up from below the stage, the middle first.
    const arrive = clamp((age - out * 0.06) / (SEND.lined - 0.06), 0, 1);
    if (arrive <= 0) return [];
    const since = age - SEND.catches - out * SEND.spread;
    if (since < 0)
      return [
        {
          x: x0,
          y: lerp(F.H + 2, lineY, ease.outCubic(arrive)),
          ch,
          tone: TONE.ink,
          ink: Math.min(0.8, arrive * 3),
        },
      ];
    // Caught: it flares, then bursts up as a spark, each at its own pace, and streams in to the
    // star: up fast at first, across later.
    const flight = SEND.settles * (0.75 + 0.45 * hash(4, k, line.length));
    const g = clamp(since / flight, 0, 1);
    if (g >= 1) return [];
    const upward = ease.outCubic(g),
      across = ease.inOutCubic(g);
    const x =
      lerp(x0, star[0], across) +
      (k - mid) * F.u * 0.03 * Math.sin(g * Math.PI) +
      Math.sin(since * (6 + 3 * hash(3, k)) + k) * F.u * 0.025 * (1 - g) +
      wind * F.u * 0.06 * Math.sin(g * Math.PI);
    const y =
      lerp(lineY, star[1], upward) - Math.sin(g * Math.PI) * F.u * (0.06 + 0.1 * hash(5, k));
    if (since < SEND.sparks)
      return [{ x: x0, y: lineY - since * F.u * 0.2, ch, tone: TONE.hot, ink: 1 }];
    return [
      {
        x,
        y,
        // Bright through the moment the screen moves on, then cooling as it nears the star.
        ch: since < 0.7 ? "*" : g < 0.75 ? "'" : ".",
        tone: since < 0.45 ? TONE.hot : g < 0.7 ? TONE.flame : TONE.warm,
        ink: 1 - sstep(0.85, 1, g),
      },
    ];
  });
  // The star the first of them make, flaring as they reach it, then one of the sky.
  const lit = age - SEND.catches - SEND.settles * 0.8;
  if (lit < 0) return letters;
  return [
    ...letters,
    lit < 0.5
      ? { x: star[0], y: star[1], ch: "*", tone: TONE.hot, ink: sstep(0, 0.12, lit) }
      : { x: star[0], y: star[1], ch: "+", tone: TONE.warm, ink: 0.85 * twinkle(999, t) },
  ];
}

// ── Aski by the fire ─────────────────────────────────────────────────────────

/** Aski at t: its five lobes (middle and radius), its eyes, a blink, and how softly the lobes meet. */
export interface AskiAtFire {
  readonly lobes: readonly (readonly [number, number, number])[];
  readonly eyes: readonly (readonly [number, number])[];
  readonly eyeHalf: number;
  readonly blink: boolean;
  readonly goo: number;
}

function blinkingAt(seed: number, e: FireEvents, t: number): boolean {
  if (e.poke?.aski && t - e.poke.at >= 0 && t - e.poke.at < 0.35) return true;
  const slot = Math.floor(t / 4.3);
  const age = t - slot * 4.3 - hash(seed, slot, 41) * 3.4;
  return age >= 0 && age < 0.13;
}

/** Where Aski looks at t, in cells off its eyes' rest: at the fire, at the person, up at sparks. */
function gazeAt(F: Fireside, seed: number, e: FireEvents, t: number): [number, number] {
  const fire: [number, number] = [-1, F.aspect * 0.15];
  const you: [number, number] = [0, 0];
  const up: [number, number] = [-0.6, -F.aspect * 0.6];
  // Now and then, a glance at the person, unasked.
  const slot = Math.floor(t / 11);
  const glanceAt = slot * 11 + hash(seed, slot, 43) * 8;
  const glance =
    hash(seed, slot, 44) < 0.6
      ? sstep(0, 0.25, t - glanceAt) * (1 - sstep(1.4, 1.7, t - glanceAt))
      : 0;
  const talk = Math.max(writingAt(e, t), glance);
  const last = e.sent.at(-1);
  const watch = last ? sstep(0.2, 0.45, t - last.at) * (1 - sstep(2.2, 2.8, t - last.at)) : 0;
  const poked =
    e.poke && !e.poke.aski
      ? sstep(0, 0.15, t - e.poke.at) * (1 - sstep(1.2, 1.6, t - e.poke.at))
      : 0;
  const base = lerp(fire[0], you[0], talk),
    baseY = lerp(fire[1], you[1], talk);
  const x = lerp(lerp(base, fire[0], poked), up[0], watch),
    y = lerp(lerp(baseY, fire[1], poked), up[1], watch);
  return [x, y];
}

function askiAt(F: Fireside, seed: number, e: FireEvents, t: number): AskiAtFire {
  const { x: ax, y: ay, s } = F.aski;
  const breath = Math.sin((t / 4.6) * TAU + hash(seed, 31) * TAU);
  // A small hop when the person starts to write: Aski turns to listen.
  const hopAge = e.writing.to === 1 ? t - e.writing.at : -1;
  const hop = hopAge >= 0 && hopAge < 0.42 ? Math.sin((hopAge / 0.42) * Math.PI) * F.u * 0.035 : 0;
  const nod = e.keys.reduce((sum, k) => sum + (t >= k ? Math.exp(-(t - k) / 0.12) : 0), 0);
  const listening = writingAt(e, t);
  const lean =
    (1 - listening) * F.u * 0.012 + F.u * 0.005 * Math.sin(t * 0.53 + hash(seed, 32) * TAU);
  const pokedAge = e.poke?.aski ? t - e.poke.at : -1;
  const squash =
    pokedAge >= 0 && pokedAge < 0.9
      ? Math.exp(-pokedAge / 0.22) * Math.cos(pokedAge * 18) * 0.14
      : 0;
  const lobes = LOBES.map((l) => {
    const upper = l.name === "crown" || l.name === "left" || l.name === "right";
    const sy = (1 + (upper ? 0.016 * breath : 0)) * (1 - squash);
    const sx = 1 + squash * 0.6;
    const dx =
      l.name === "crown" ? -lean : l.name === "footL" || l.name === "footR" ? 0 : -lean * 0.5;
    const dy = l.name === "crown" ? nod * F.u * 0.006 : 0;
    return [
      ax + l.x * s * sx + dx,
      ay + l.y * s * sy - hop + dy,
      l.r * s * (1 + squash * 0.2),
    ] as const;
  });
  const crown = lobes[0]!,
    rest = LOBES[0]!;
  const [gx, gy] = gazeAt(F, seed, e, t);
  const eyes = EYES.centers.map(
    ([x, y]) =>
      [crown[0] + (x - rest.x) * s + gx, crown[1] + (y - rest.y) * s * (1 - squash) + gy] as const,
  );
  return {
    lobes,
    eyes,
    eyeHalf: (EYES.height / 2) * s * 0.8,
    blink: blinkingAt(seed, e, t),
    goo: 3 * s + F.u * 0.004,
  };
}

// ── The frame ────────────────────────────────────────────────────────────────

/** Everything the shader needs for one frame. */
export interface FireFrame {
  readonly fireside: Fireside;
  readonly level: number;
  readonly glow: number;
  readonly wind: number;
  readonly aski: AskiAtFire;
  readonly marks: readonly Mark[];
}

/** How long a send's words take to become a star: past it, all of them have reached it. */
export const SETTLED = SEND.catches + SEND.spread + SEND.settles;
/** When the whole line of sent words has caught, in seconds after the send. */
export const CAUGHT = SEND.catches + SEND.spread;

export function fireFrame(
  t: number,
  stage: FireStage,
  e: FireEvents,
  visit: { readonly seed: number; readonly past: number },
): FireFrame {
  const F = firesideOf(stage);
  const level = levelAt(visit.seed, e, t);
  const wind = windAt(visit.seed, t);
  return {
    fireside: F,
    level,
    glow: glowAt(visit.seed, level, t),
    wind,
    aski: askiAt(F, visit.seed, e, t),
    marks: [
      // Each line sent becomes the next star after the chats before.
      ...e.sent.flatMap((s, k) => sentLine(F, s, starSpot(F, visit.past + k), t, wind)),
      ...bursts(F, visit.seed, e, t, wind),
      ...sparks(F, visit.seed, t, level, wind),
      ...shootingStar(F, visit.seed, e, t),
      ...mug(F, e, t),
      ...pastStars(F, visit.past, t),
    ].slice(0, MAX_MARKS),
  };
}
