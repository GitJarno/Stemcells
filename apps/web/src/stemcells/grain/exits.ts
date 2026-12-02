// How a scene leaves when the message is sent: its grains are let go and carried. Each exit is a
// way of letting go (a front that crosses the picture) and a field that carries what is loose.
// Light grains go first and farthest. Pure: the same grains and times give the same exit.

import type { Bodies } from "./bodies.ts";
import type { Sprite } from "./motor.ts";

export type ExitName = "gust" | "wash" | "updraft" | "gather";

export interface ExitStage {
  /** Where the words landed, in cells: a wave starts there, a fire's heat, a gathering. */
  readonly origin: readonly [number, number];
  /** Where the new Cell goes, in cells; it may lie outside the grid. */
  readonly target: readonly [number, number];
  /** The Cell's colour, 0 to 1 a channel. */
  readonly tone: readonly [number, number, number];
}

export interface Exit {
  readonly name: ExitName;
  /** Seconds until nothing of the scene is left. */
  readonly lasts: number;
  /** Moves the grains to `age` seconds into the exit, a step of `dt`; what else shows over them. */
  step(b: Bodies, age: number, dt: number): readonly Sprite[];
}

const smooth = (a: number, b: number, v: number): number => {
  const u = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return u * u * (3 - 2 * u);
};

/**
 * Air that turns: the curl of three slow waves, so it has no springs or sinks and grains swirl
 * without bunching. Cells a second, for a strength of 1.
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
 * The wind takes it: a gust crosses from the left, the picture leans ahead of it, and each grain
 * holds as long as its weight lets it, then goes with the air, turning in it.
 */
function gust(): Exit {
  const flow: [number, number] = [0, 0];
  return {
    name: "gust",
    lasts: 2.1,
    step(b, age, dt) {
      const { cols, rows, n, body, vx, vy, mass, loose, own } = b;
      const speed = (cols + 30) / 0.62;
      for (let i = 0; i < n; i++) {
        const k = i * 4,
          hx = (i % cols) + 0.5,
          hy = Math.floor(i / cols) + 0.5;
        if (loose[i]! < 0) {
          const front =
            -14 + speed * age + 7 * Math.sin(hy * 0.11 + 1.7) + 4 * Math.sin(hy * 0.31 + age * 5);
          const ahead = hx - front;
          const hold = 3 + mass[i]! * 12 + own[i]! * 6;
          if (ahead < -hold) {
            loose[i] = 0;
            vx[i] = 14 + 20 * own[i]!;
            vy[i] = -6 * (1 - mass[i]!) + (own[i]! - 0.5) * 8;
          } else {
            // Ahead of the gust everything leans with it, the light things most.
            const lean = (1 - smooth(-hold, 16, ahead)) * (2.6 - 1.8 * mass[i]!);
            const tremble = Math.sin(age * 38 + own[i]! * 40) * 0.18 * lean;
            body[k] = body[k]! + (lean + tremble - body[k]!) * Math.min(1, dt * 16);
            body[k + 1] =
              body[k + 1]! + (-0.25 * lean + tremble - body[k + 1]!) * Math.min(1, dt * 16);
          }
          continue;
        }
        const since = loose[i]! + dt;
        loose[i] = since;
        const x = hx + body[k]!,
          y = hy + body[k + 1]!;
        swirl(x, y, age, flow);
        const gustiness = 0.75 + 0.5 * Math.sin(x * 0.05 - age * 6 + y * 0.02);
        const wx = 78 * gustiness + flow[0] * 2.6,
          wy = -9 - 12 * (1 - mass[i]!) + flow[1] * 2.6 + (hy / rows - 0.5) * 16;
        const tau = 0.05 + 0.2 * mass[i]!;
        vx[i] = vx[i]! + ((wx - vx[i]!) / tau) * dt;
        vy[i] = vy[i]! + ((wy - vy[i]!) / tau + 16 * mass[i]!) * dt;
        body[k] = body[k]! + vx[i]! * dt;
        body[k + 1] = body[k + 1]! + vy[i]! * dt;
        fades(b, i, since, 0.6 + 0.65 * own[i]!);
      }
      return [];
    },
  };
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
      const { cols, rows, n, body, look, vx, vy, mass, loose, own } = b;
      const radius = 150 * Math.max(0, age - 0.05);
      for (let i = 0; i < n; i++) {
        const k = i * 4,
          hx = (i % cols) + 0.5,
          hy = Math.floor(i / cols) + 0.5;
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
            look[k + 3] = 0.7 * rise * rise;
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
        look[k + 3] = 0.7 * Math.exp(-since / 0.2);
        // It clears as it falls past the stage, well down the page.
        const below = hy + body[k + 1]! - rows;
        const life = 0.9 + 0.5 * own[i]!;
        body[k + 2] = 1 - 0.4 * smooth(0.3, 1, since / life);
        body[k + 3] = Math.min(
          1 - smooth(0.6, 1, since / life),
          1 - smooth(rows * 0.5, rows * 1.1, below),
        );
      }
      return [];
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
      const { cols, n, body, look, vx, vy, mass, loose, own } = b;
      const radius = 30 * age + 190 * age * age;
      for (let i = 0; i < n; i++) {
        const k = i * 4,
          hx = (i % cols) + 0.5,
          hy = Math.floor(i / cols) + 0.5;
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
      return [];
    },
  };
}

/**
 * It becomes the Cell: everything is drawn in to where the words are, turning as water does down
 * a drain, into one bright grain; and that grain is thrown to where the Cell goes.
 */
function gather(stage: ExitStage): Exit {
  const [ox, oy] = stage.origin;
  const [tx, ty] = stage.target;
  const THROWN = 1.02,
    FLIGHT = 0.5;
  let taken = 0,
    whole = 0;
  const trail: { x: number; y: number; at: number }[] = [];
  return {
    name: "gather",
    lasts: THROWN + FLIGHT + 0.35,
    step(b, age, dt) {
      const { cols, rows, n, body, look, vx, vy, mass, loose, own } = b;
      const reach = Math.hypot(Math.max(ox, cols - ox), Math.max(oy, rows - oy));
      // The grain everything gathers in: it winds up a little, then flies an arc to its place.
      const u = Math.min(1, Math.max(0, (age - THROWN) / FLIGHT));
      const fly = u * u * (3 - 2 * u) * u;
      const wind = age < THROWN ? 0 : Math.sin(Math.min(1, u * 5) * Math.PI) * 3 * (1 - u);
      const cx = ox + (tx - ox) * fly - wind * Math.sign(tx - ox || 1),
        cy = oy + (ty - oy) * fly - Math.sin(u * Math.PI) * 14 * (ty < oy ? 0.6 : -0.6) + wind;
      if (whole === 0) for (let i = 0; i < n; i++) if (body[i * 4 + 3]! > 0) whole++;
      for (let i = 0; i < n; i++) {
        const k = i * 4,
          hx = (i % cols) + 0.5,
          hy = Math.floor(i / cols) + 0.5;
        if (loose[i]! < 0) {
          const d = Math.hypot(hx - ox, hy - oy);
          // The far edge lets go first, so the picture closes in on the words.
          if (age > 0.04 + (1 - d / reach) * 0.3 + own[i]! * 0.12) {
            loose[i] = 0;
            vx[i] = 0;
            vy[i] = 0;
          }
          continue;
        }
        if (body[k + 3] === 0) continue;
        const since = loose[i]! + dt;
        loose[i] = since;
        const dx = cx - (hx + body[k]!),
          dy = cy - (hy + body[k + 1]!),
          d = Math.sqrt(dx * dx + dy * dy) + 1e-4;
        if (d < 2.4 + 60 * dt) {
          body[k + 3] = 0;
          taken++;
          continue;
        }
        const pull = (240 + 1500 * since) * (1.25 - 0.5 * mass[i]!);
        const turn = 150 * Math.max(0, 1 - since / 0.8) * (0.6 + 0.8 * own[i]!);
        const drag = Math.exp(-2.6 * dt);
        vx[i] = (vx[i]! + ((dx / d) * pull - (dy / d) * turn) * dt) * drag;
        vy[i] = (vy[i]! + ((dy / d) * pull + (dx / d) * turn) * dt) * drag;
        body[k] = body[k]! + vx[i]! * dt;
        body[k + 1] = body[k + 1]! + vy[i]! * dt;
        // Drawn thin and bright as it nears.
        const near = 1 - smooth(0, 26, d);
        body[k + 2] = 1 - 0.45 * near;
        look[k + 1] = 0.55 * near;
      }
      const full = whole > 0 ? Math.sqrt(taken / whole) : 0;
      const landed = smooth(0.85, 1, u);
      trail.push({ x: cx, y: cy, at: age });
      while (trail.length > 0 && age - trail[0]!.at > 0.22) trail.shift();
      const white: readonly [number, number, number] = [1, 0.97, 0.9];
      const sprites: Sprite[] =
        age < THROWN
          ? []
          : trail.map((p) => ({
              x: p.x,
              y: p.y,
              radius: 1.3 * (1 - (age - p.at) / 0.22),
              glow: 0.5,
              rgb: stage.tone,
              alpha: 0.5 * (1 - (age - p.at) / 0.22) * (1 - landed),
            }));
      const tail = Math.max(0, age - THROWN - FLIGHT);
      sprites.push({
        x: cx,
        y: cy,
        radius: (0.7 + 2.4 * full) * (1 + 0.25 * Math.sin(age * 26) * (1 - u)) * (1 - 0.5 * landed),
        glow: 0.9 * (1 - 0.4 * landed),
        rgb: u > 0 ? stage.tone : white,
        alpha: full > 0 ? 1 - smooth(0.05, 0.3, tail) : 0,
      });
      // Where it lands, one ring.
      if (tail > 0)
        sprites.push({
          x: tx,
          y: ty,
          radius: 2 + 26 * tail,
          glow: 0.25,
          rgb: stage.tone,
          alpha: 0.35 * (1 - smooth(0, 0.3, tail)),
        });
      return sprites;
    },
  };
}

export function exitOf(name: ExitName, stage: ExitStage): Exit {
  switch (name) {
    case "gust":
      return gust();
    case "wash":
      return wash(stage);
    case "updraft":
      return updraft(stage);
    case "gather":
      return gather(stage);
  }
}
