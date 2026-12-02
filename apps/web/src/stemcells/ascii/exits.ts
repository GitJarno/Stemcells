// How a scene leaves when the message is sent: its grains are let go and carried. Each exit is a
// way of letting go (a front that crosses the picture) and a field that carries what is loose:
// the pond is washed away by the wave the words make, the fireside goes up as embers. Light grains
// go first and farthest. In points (`motor.ts`). Pure: the same grains and times give the same exit.

import type { Bodies } from "./grains.ts";

export type ExitName = "wash" | "updraft";

export interface ExitStage {
  /** Where the words landed, in points: a wave starts there, or a fire's heat. */
  readonly origin: readonly [number, number];
}

export interface Exit {
  readonly name: ExitName;
  /** Seconds until nothing of the scene is left. */
  readonly lasts: number;
  /** Moves the grains to `age` seconds into the exit, a step of `dt`. */
  step(b: Bodies, age: number, dt: number): void;
}

const smooth = (a: number, b: number, v: number): number => {
  const u = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return u * u * (3 - 2 * u);
};

/**
 * Air that turns: the curl of three slow waves, so it has no springs or sinks and grains swirl
 * without bunching. Points a second, for a strength of 1.
 */
function swirl(x: number, y: number, t: number, into: [number, number]): void {
  const a = x * 0.061 + t * 0.9,
    b = y * 0.083 - t * 0.7,
    c = x * 0.137 - t * 1.3,
    d = y * 0.171 + t * 1.1,
    e = (x + y) * 0.033 + t * 0.5,
    f = (x - y) * 0.041 - t * 0.4;
  into[0] =
    Math.sin(a) * -Math.sin(b) * 0.083 * 12 +
    0.5 * Math.sin(c) * -Math.sin(d) * 0.171 * 6 +
    Math.cos(e) * 0.033 * 14 -
    -Math.cos(f) * 0.041 * 14;
  into[1] = -(
    Math.cos(a) * Math.cos(b) * 0.061 * 12 +
    0.5 * Math.cos(c) * Math.cos(d) * 0.137 * 6 +
    Math.cos(e) * 0.033 * 14 +
    Math.cos(f) * 0.041 * 14
  );
}

/** A loose grain's last moments: it shrinks and clears over the end of its life. */
function fades(b: Bodies, i: number, since: number, life: number): void {
  const k = i * 4,
    u = since / life;
  b.body[k + 2] = 1 - 0.55 * smooth(0.2, 1, u);
  b.body[k + 3] = 1 - smooth(0.55, 1, u);
}

/**
 * Washed away: a wave spreads from where the words fell. As it passes, each grain turns to foam,
 * is thrown out and up by it, and falls off the page as water does.
 */
function wash(stage: ExitStage): Exit {
  const [ox, oy] = stage.origin;
  return {
    name: "wash",
    lasts: 2.2,
    step(b, age, dt) {
      const { cols, rows, n, w, h, body, look, vx, vy, mass, loose, own } = b;
      const tall = rows * h;
      const radius = 150 * Math.max(0, age - 0.05);
      for (let i = 0; i < n; i++) {
        const k = i * 4,
          hx = ((i % cols) + 0.5) * w,
          hy = (Math.floor(i / cols) + 0.5) * h;
        if (loose[i]! < 0) {
          const dx = hx - ox,
            dy = hy - oy,
            d = Math.sqrt(dx * dx + dy * dy) + 1e-4;
          const ahead = d - radius;
          if (ahead < -own[i]! * 4) {
            loose[i] = 0;
            const out = (30 + 34 * own[i]!) * (1 - 0.45 * mass[i]!);
            vx[i] = (dx / d) * out;
            vy[i] = (dy / d) * out * 0.7 - (16 + 30 * own[i]!);
            look[k + 1] = 1;
          } else if (ahead < 9) {
            // The wave's face: the grains ahead of it rise and whiten as it comes.
            const rise = 1 - ahead / 9;
            look[k + 3] = 0.3 * rise * rise;
            look[k + 1] = 0.6 * rise * rise;
            body[k] = (dx / d) * 1.4 * rise;
            body[k + 1] = (dy / d) * 1.4 * rise - 0.8 * rise;
          }
          continue;
        }
        const since = loose[i]! + dt;
        loose[i] = since;
        const drag = Math.exp(-0.7 * dt);
        vx[i] = vx[i]! * drag;
        vy[i] = vy[i]! * drag + (170 + 60 * mass[i]!) * dt;
        body[k] = body[k]! + vx[i]! * dt;
        body[k + 1] = body[k + 1]! + vy[i]! * dt;
        look[k + 1] = Math.exp(-since / 0.32);
        look[k + 3] = 0.3 * Math.exp(-since / 0.2);
        // It clears as it falls past the stage, well down the page.
        const below = hy + body[k + 1]! - tall;
        const life = 0.9 + 0.5 * own[i]!;
        body[k + 2] = 1 - 0.4 * smooth(0.3, 1, since / life);
        body[k + 3] = Math.min(
          1 - smooth(0.6, 1, since / life),
          1 - smooth(tall * 0.5, tall * 1.1, below),
        );
      }
    },
  };
}

/**
 * The fire's heat takes it: heat spreads from the fire, each grain it reaches catches as an ember
 * and rises on it, turning in the plume, cooling to ash as it climbs.
 */
function updraft(stage: ExitStage): Exit {
  const [ox, oy] = stage.origin;
  const flow: [number, number] = [0, 0];
  return {
    name: "updraft",
    lasts: 2.4,
    step(b, age, dt) {
      const { cols, n, w, h, body, look, vx, vy, mass, loose, own } = b;
      const radius = 30 * age + 190 * age * age;
      for (let i = 0; i < n; i++) {
        const k = i * 4,
          hx = ((i % cols) + 0.5) * w,
          hy = (Math.floor(i / cols) + 0.5) * h;
        if (loose[i]! < 0) {
          const dx = hx - ox,
            dy = (hy - oy) * 1.25,
            d = Math.sqrt(dx * dx + dy * dy) + 1e-4;
          const ahead = d - radius + own[i]! * 7 + mass[i]! * 6;
          if (ahead < 0) {
            loose[i] = 0;
            vx[i] = (dx / d) * (5 + 12 * own[i]!);
            vy[i] = (dy / d) * 5 - (8 + 22 * own[i]!);
            look[k] = 1;
          } else if (ahead < 7) {
            // It glows before it catches.
            look[k] = 0.75 * (1 - ahead / 7);
            look[k + 3] = 0.3 * (1 - ahead / 7);
          }
          continue;
        }
        const since = loose[i]! + dt;
        loose[i] = since;
        const x = hx + body[k]!,
          y = hy + body[k + 1]!;
        swirl(x, y, age * 1.3, flow);
        const life = 0.85 + 0.85 * own[i]!;
        const heat = Math.max(0, 1 - since / (life * 0.8));
        // Drawn in toward the plume while low and hot, then spread by the air above.
        const draw = (ox - x) * 2.2 * heat * smooth(0, 30, oy - y + 20);
        const lift = -(46 + 95 * (1 - mass[i]!)) * (0.35 + 0.65 * heat);
        const drag = Math.exp(-1.5 * dt);
        vx[i] = (vx[i]! + (draw + flow[0] * 30) * dt) * drag;
        vy[i] = (vy[i]! + (lift + flow[1] * 30) * dt) * drag;
        body[k] = body[k]! + vx[i]! * dt;
        body[k + 1] = body[k + 1]! + vy[i]! * dt;
        look[k] = heat * (0.75 + 0.25 * Math.sin(since * 30 + own[i]! * 50));
        look[k + 2] = smooth(0.45, 0.95, since / life) * 0.8;
        look[k + 3] = 0.25 * heat;
        fades(b, i, since, life);
      }
    },
  };
}

export function exitOf(name: ExitName, stage: ExitStage): Exit {
  switch (name) {
    case "wash":
      return wash(stage);
    case "updraft":
      return updraft(stage);
  }
}
