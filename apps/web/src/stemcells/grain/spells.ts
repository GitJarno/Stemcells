// Words that do something when the person writes them in the draft: the weather turns, the fire
// flares, the grains shiver. A registry, so a new one is a line.

import type { Conditions } from "./world.ts";

export interface Spell {
  /** How long it holds, in seconds, easing in and out. */
  readonly lasts: number;
  /** The weather with the spell on it, by how much of it is cast (0 to 1). */
  readonly weather?: (c: Conditions, k: number) => Conditions;
  /** A ring through the grains from a spot, as shares of the stage. */
  readonly shock?: readonly [number, number];
  /** The fire flares. */
  readonly flare?: boolean;
}

const mix = (a: number, b: number, k: number) => a + (b - a) * k;
/** The hour as night comes on: dusk at none of it, full dark at all of it. */
const dusk = (c: Conditions, k: number): number => {
  const dark = c.hour < 6.5 || c.hour > 19.5;
  return dark ? c.hour : mix(c.hour, c.hour < 12 ? 4.9 : 21.1, Math.min(1, k * 1.2)) + 0;
};

const SPELLS: Readonly<Record<string, Spell>> = {
  snow: { lasts: 40, weather: (c, k) => ({ ...c, snow: Math.max(c.snow, k) }) },
  winter: {
    lasts: 60,
    weather: (c, k) => ({ ...c, snow: Math.max(c.snow, k), frost: Math.max(c.frost, k) }),
  },
  ice: { lasts: 60, weather: (c, k) => ({ ...c, frost: Math.max(c.frost, k) }) },
  summer: {
    lasts: 60,
    weather: (c, k) => ({ ...c, snow: c.snow * (1 - k), frost: c.frost * (1 - k) }),
  },
  spring: {
    lasts: 60,
    weather: (c, k) => ({
      ...c,
      blossom: Math.max(c.blossom, k),
      snow: c.snow * (1 - k),
      frost: c.frost * (1 - k),
      leaves: c.leaves * (1 - k),
    }),
  },
  autumn: { lasts: 60, weather: (c, k) => ({ ...c, leaves: Math.max(c.leaves, k) }) },
  leaves: { lasts: 60, weather: (c, k) => ({ ...c, leaves: Math.max(c.leaves, k) }) },
  night: { lasts: 90, weather: (c, k) => ({ ...c, hour: dusk(c, k) }) },
  moon: {
    lasts: 90,
    weather: (c, k) => ({ ...c, hour: dusk(c, k), moonLit: mix(c.moonLit, 1, k) }),
  },
  day: {
    lasts: 90,
    weather: (c, k) => ({
      ...c,
      hour:
        c.hour > 6.5 && c.hour < 19.5
          ? c.hour
          : mix(c.hour < 12 ? 5 : 21, c.hour < 12 ? 6.6 : 19.4, k),
    }),
  },
  wind: { lasts: 14, shock: [0, 0.5], weather: (c, k) => ({ ...c, wind: Math.max(c.wind, k) }) },
  boom: { lasts: 2, shock: [0.5, 0.5] },
  fire: { lasts: 2, flare: true },
};

export function spellOf(word: string): Spell | null {
  return SPELLS[word] ?? null;
}
