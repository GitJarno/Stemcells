// The grains' bodies: each cell's dot has a home and, off it, an offset and a pace of its own. Held,
// a grain is on a spring to its home, so a touch passes through the picture and it settles again;
// let go (`exits.ts`), it is carried. Pure: no DOM, no clock but the one it is given.

import { hash } from "../aski/math.ts";

export interface Bodies {
  readonly cols: number;
  readonly rows: number;
  readonly n: number;
  /** For the motor, four a grain: its offset across and down in cells, its size, how much shows. */
  readonly body: Float32Array;
  /** For the motor, four a grain: an ember's heat, a wave's foam, ash, and a swell on its size. */
  readonly look: Float32Array;
  /** Its pace, cells a second. */
  readonly vx: Float32Array;
  readonly vy: Float32Array;
  /** How heavy it is, 0 to 1: light grains are carried first and farthest. */
  readonly mass: Float32Array;
  /** Seconds since it was let go; below zero while its home holds it. */
  readonly loose: Float32Array;
  /** A number of its own, 0 to 1, so no two grains do quite the same. */
  readonly own: Float32Array;
}

export function bodiesOf(cols: number, rows: number, seed: number): Bodies {
  const n = cols * rows;
  const body = new Float32Array(n * 4);
  const own = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    body[i * 4 + 2] = 1;
    body[i * 4 + 3] = 1;
    own[i] = hash(seed, i, 7);
  }
  return {
    cols,
    rows,
    n,
    body,
    look: new Float32Array(n * 4),
    vx: new Float32Array(n),
    vy: new Float32Array(n),
    mass: new Float32Array(n).fill(0.5),
    loose: new Float32Array(n).fill(-1),
    own,
  };
}

/** A push through the picture from a spot at a time: a ring that spreads and fades. */
export interface Shock {
  readonly x: number;
  readonly y: number;
  readonly at: number;
  readonly strength: number;
}

export interface Touch {
  /** Where the pointer is over the grains, in cells, and how fast it moves; null when away. */
  readonly pointer: { readonly x: number; readonly y: number } | null;
  readonly shocks: readonly Shock[];
}

/** A shock's ring: how fast it spreads (cells a second), how wide, and how long it lasts. */
export const SHOCK = { speed: 62, width: 5, life: 1.1 } as const;
/** The lens under the pointer: its reach in cells, how far it parts the grains, how much it swells them. */
const LENS = { reach: 6.5, part: 1.5, swell: 0.4 } as const;
/** The spring home: its stiffness and its damping, a little under critical so a grain settles with one overshoot. */
const SPRING = { k: 230, c: 15 } as const;

/**
 * Moves the held grains one step: toward home, parted and swelled by the pointer, pushed by each
 * shock's ring. Says whether any is still off its home, so a still picture costs nothing.
 */
export function settle(b: Bodies, touch: Touch, t: number, dt: number): boolean {
  const { cols, n, body, look, vx, vy, loose } = b;
  const step = Math.min(dt, 1 / 30);
  const shocks = touch.shocks.filter((s) => t >= s.at && t - s.at < SHOCK.life);
  const pointer = touch.pointer;
  let moving = shocks.length > 0 || pointer !== null;
  for (let i = 0; i < n; i++) {
    if (loose[i]! >= 0) continue;
    const hx = (i % cols) + 0.5,
      hy = Math.floor(i / cols) + 0.5;
    let tx = 0,
      ty = 0,
      swell = 0,
      ax = 0,
      ay = 0;
    if (pointer) {
      const dx = hx - pointer.x,
        dy = hy - pointer.y,
        d2 = dx * dx + dy * dy;
      if (d2 < LENS.reach * LENS.reach * 6) {
        const d = Math.sqrt(d2) + 1e-4,
          w = Math.exp(-d2 / (LENS.reach * LENS.reach));
        const part = (LENS.part * (d / LENS.reach) * w * 2.33) / d;
        tx = dx * part;
        ty = dy * part;
        swell = LENS.swell * w;
      }
    }
    for (const s of shocks) {
      const age = t - s.at,
        dx = hx - s.x,
        dy = hy - s.y,
        d = Math.sqrt(dx * dx + dy * dy) + 1e-4,
        off = Math.abs(d - age * SHOCK.speed);
      if (off >= SHOCK.width) continue;
      const push =
        (s.strength * 1500 * (1 - off / SHOCK.width) * Math.exp(-age / 0.4)) / (1 + d * 0.035);
      ax += (dx / d) * push;
      ay += (dy / d) * push;
      swell += 0.5 * s.strength * (1 - off / SHOCK.width) * Math.exp(-age / 0.5);
    }
    const k = i * 4;
    const ox = body[k]!,
      oy = body[k + 1]!;
    const nvx = vx[i]! + (ax - SPRING.k * (ox - tx) - SPRING.c * vx[i]!) * step,
      nvy = vy[i]! + (ay - SPRING.k * (oy - ty) - SPRING.c * vy[i]!) * step;
    vx[i] = nvx;
    vy[i] = nvy;
    body[k] = ox + nvx * step;
    body[k + 1] = oy + nvy * step;
    const now = look[k + 3]! + (swell - look[k + 3]!) * Math.min(1, step * 14);
    look[k + 3] = now;
    if (
      !moving &&
      (Math.abs(body[k]!) > 0.004 ||
        Math.abs(body[k + 1]!) > 0.004 ||
        Math.abs(nvx) > 0.02 ||
        Math.abs(nvy) > 0.02 ||
        now > 0.004)
    )
      moving = true;
  }
  return moving;
}

/** Puts every grain home, whole and still. */
export function rest(b: Bodies): void {
  b.body.fill(0);
  b.look.fill(0);
  b.vx.fill(0);
  b.vy.fill(0);
  b.loose.fill(-1);
  for (let i = 0; i < b.n; i++) {
    b.body[i * 4 + 2] = 1;
    b.body[i * 4 + 3] = 1;
  }
}
