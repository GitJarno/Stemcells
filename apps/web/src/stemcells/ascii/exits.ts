// How a scene comes and goes: one front crosses the picture (from where the words are, or the
// scene's heart) and each grain it reaches answers the same way, so the eye follows one calm
// motion. In points (`motor.ts`). Pure: a grain's place is a function of how long ago the front
// reached it, so the same times give the same passage.

import type { Bodies } from "./grains.ts";

export type ExitName = "wash" | "updraft";

export interface ExitStage {
  /** Where the words landed, in points: a ring starts there, or a fire's heat. */
  readonly origin: readonly [number, number];
  /** How far the farthest grain is from there. */
  readonly far: number;
}

export interface Exit {
  readonly name: ExitName;
  /** Seconds until the front has reached every grain, and until the passage is over. */
  readonly crossed: number;
  readonly lasts: number;
  /** Moves the grains to `age` seconds into the passage, a step of `dt`. */
  step(b: Bodies, age: number, dt: number): void;
}

const smooth = (a: number, b: number, v: number): number => {
  const u = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return u * u * (3 - 2 * u);
};

/**
 * The longest a front takes to cross a scene, in seconds: on a wide pane it goes faster, so the
 * chat under a scene that leaves is clear as soon as on a phone.
 */
const CROSSES = 0.8;

/** The ring: how fast it spreads, how far ahead of it the water lifts, and how long a grain it passed takes to go. */
const RING = { speed: 150, crest: 14, lift: 1.8, carry: 8, sink: 3.5, life: 0.62 } as const;

/**
 * The ring the words make spreads across the pond. Ahead of it each character lifts and pales;
 * as it passes, the character is carried a little way out, sinks and is gone. What has more ink
 * (the koi, a pad) takes a moment longer than the water round it.
 */
function wash(stage: ExitStage): Exit {
  const [ox, oy] = stage.origin;
  const speed = Math.max(RING.speed, stage.far / CROSSES);
  return {
    name: "wash",
    crossed: stage.far / speed,
    lasts: stage.far / speed + RING.life * 1.45 + 0.1,
    step(b, age, dt) {
      const { cols, n, w, h, body, look, mass, loose, own } = b;
      const radius = speed * age;
      for (let i = 0; i < n; i++) {
        const k = i * 4,
          dx = ((i % cols) + 0.5) * w - ox,
          dy = (Math.floor(i / cols) + 0.5) * h - oy,
          d = Math.sqrt(dx * dx + dy * dy) + 1e-4;
        if (loose[i]! < 0) {
          const ahead = d - radius + own[i]! * 5;
          if (ahead < 0) loose[i] = 0;
          else if (ahead < RING.crest) {
            const rise = (1 - ahead / RING.crest) ** 2;
            body[k + 1] = -RING.lift * rise;
            look[k + 1] = 0.5 * rise;
            look[k + 3] = 0.22 * rise;
          }
          continue;
        }
        const since = loose[i]! + dt;
        loose[i] = since;
        const u = Math.min(1, since / (RING.life * (0.85 + 0.5 * mass[i]! + 0.1 * own[i]!)));
        const held = (1 - u) ** 2,
          out = RING.carry * (1 - held);
        body[k] = (dx / d) * out;
        body[k + 1] = (dy / d) * out * 0.6 - RING.lift * held + RING.sink * u * u;
        body[k + 2] = 1 - 0.35 * u;
        body[k + 3] = 1 - smooth(0.2, 1, u);
        look[k + 1] = 0.5 * held;
        look[k + 3] = 0.22 * held;
      }
    },
  };
}

/** The heat: how fast it spreads, how far ahead of it things glow, and how an ember rises. */
const HEAT = { speed: 135, glow: 16, life: 1.05, rise: 44, sway: 2.2 } as const;

/**
 * The fire's heat spreads from its foot. Ahead of it each character warms; reached, it catches,
 * and rises straight as an ember, swaying a little, cooling to a spark and then to nothing. Thin
 * things catch first.
 */
function updraft(stage: ExitStage): Exit {
  const [ox, oy] = stage.origin;
  const speed = Math.max(HEAT.speed, (stage.far + 12) / CROSSES);
  return {
    name: "updraft",
    crossed: (stage.far + 12) / speed,
    lasts: (stage.far + 12) / speed + HEAT.life * 1.3 + 0.1,
    step(b, age, dt) {
      const { cols, n, w, h, body, look, mass, loose, own } = b;
      const radius = speed * age;
      for (let i = 0; i < n; i++) {
        const k = i * 4,
          dx = ((i % cols) + 0.5) * w - ox,
          dy = (Math.floor(i / cols) + 0.5) * h - oy,
          d = Math.sqrt(dx * dx + dy * dy) + 1e-4;
        if (loose[i]! < 0) {
          const ahead = d - radius + mass[i]! * 8 + own[i]! * 4;
          if (ahead < 0) loose[i] = 0;
          else if (ahead < HEAT.glow) {
            const warm = (1 - ahead / HEAT.glow) ** 2;
            look[k] = 0.8 * warm;
            look[k + 3] = 0.12 * warm;
          }
          continue;
        }
        const since = loose[i]! + dt;
        loose[i] = since;
        const u = Math.min(1, since / (HEAT.life * (0.85 + 0.45 * own[i]!)));
        const climbed = HEAT.rise * (1.3 - 0.5 * mass[i]! + 0.4 * own[i]!) * u ** 1.6;
        body[k] =
          (Math.sin(since * 3.1 + own[i]! * 6.28) * HEAT.sway + (dx / d) * 3 * (dy < 0 ? 1 : 0.4)) *
          u;
        body[k + 1] = -climbed;
        body[k + 2] = 1 - 0.4 * u;
        body[k + 3] = 1 - smooth(0.45, 1, u);
        // Past 1 it is an ember (`motor.ts`): its heat is what is over.
        look[k] = 1 + (1 - u) ** 1.3;
        look[k + 2] = 0.7 * smooth(0.55, 1, u);
        look[k + 3] = 0.12 * (1 - u);
      }
    },
  };
}

/** A scene's coming: how long its front takes to cross at most, and a grain to settle. */
const ARRIVAL = { crosses: 0.5, slowest: 240, life: 0.42, rise: 3 } as const;

/**
 * The same passages turned round, and brisk: the pond fills in as a ring from its middle, each
 * character rising pale into its place; the fireside is lit from the fire's foot, each character
 * warm as the light first reaches it.
 */
function arrival(name: ExitName, stage: ExitStage): Exit {
  const [ox, oy] = stage.origin;
  const speed = Math.max(ARRIVAL.slowest, stage.far / ARRIVAL.crosses);
  const crossed = stage.far / speed;
  return {
    name,
    crossed,
    lasts: crossed + ARRIVAL.life * 1.2 + 0.05,
    step(b, age, dt) {
      const { cols, n, w, h, body, look, loose, own } = b;
      const radius = speed * age;
      for (let i = 0; i < n; i++) {
        const k = i * 4,
          dx = ((i % cols) + 0.5) * w - ox,
          dy = (Math.floor(i / cols) + 0.5) * h - oy;
        if (loose[i]! < 0) {
          body[k + 3] = 0;
          if (Math.sqrt(dx * dx + dy * dy) - radius + own[i]! * 8 < 0) loose[i] = 0;
          continue;
        }
        const since = loose[i]! + dt;
        loose[i] = since;
        const u = Math.min(1, since / (ARRIVAL.life * (0.85 + 0.35 * own[i]!)));
        const left = (1 - u) ** 2;
        body[k + 1] = ARRIVAL.rise * left;
        body[k + 2] = 1 - 0.2 * left;
        body[k + 3] = smooth(0, 0.7, u);
        look[k + (name === "wash" ? 1 : 0)] = (name === "wash" ? 0.45 : 0.8) * left;
      }
    },
  };
}

export function arrivalOf(name: ExitName, stage: ExitStage): Exit {
  return arrival(name, stage);
}

export function exitOf(name: ExitName, stage: ExitStage): Exit {
  switch (name) {
    case "wash":
      return wash(stage);
    case "updraft":
      return updraft(stage);
  }
}
