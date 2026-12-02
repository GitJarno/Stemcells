// The weather every scene shares: the hour, the season and the moon where the person is, from the
// clock and nothing else. Pure, so a moment can be drawn again.

export interface Conditions {
  /** The hour of the day, 0 to 24. */
  readonly hour: number;
  /** How much of the moon is lit tonight, 0 (new) to 1 (full), and whether it is growing. */
  readonly moonLit: number;
  readonly waxing: boolean;
  /** Winter's ice and snow on things, falling snow, and autumn's leaves: each 0 to 1. */
  readonly frost: number;
  readonly snow: number;
  readonly leaves: number;
  /** Spring's blossom, 0 to 1, and how hard the air moves, 0 (still) to 1. */
  readonly blossom: number;
  readonly wind: number;
}

const DAY = 86_400_000;
/** A new moon (6 January 2000, 18:14 UTC) and the days from one to the next. */
const NEW_MOON = Date.UTC(2000, 0, 6, 18, 14);
const LUNATION = 29.530588853;

/** How far through its month the moon is at a time, 0 (new) through 0.5 (full) to 1. */
export function moonAge(at: number): number {
  const turns = (at - NEW_MOON) / DAY / LUNATION;
  return turns - Math.floor(turns);
}

/** A day of the year's place in the seasons where winter is the year's turn: 0 at midwinter. */
const fromMidwinter = (date: Date, south: boolean): number => {
  const start = Date.UTC(date.getFullYear(), 0, 1);
  const day = (Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - start) / DAY;
  const turn = ((day + 10 + (south ? 182.6 : 0)) / 365.25) % 1;
  return Math.min(turn, 1 - turn) * 2;
};

const ramp = (from: number, to: number, v: number): number =>
  Math.min(1, Math.max(0, (v - from) / (to - from)));

/** The conditions at a date; `south` for the southern half of the world, where seasons are turned. */
export function conditionsAt(date: Date, south = false): Conditions {
  const age = moonAge(date.getTime());
  // 0 at midwinter, 1 at midsummer.
  const year = fromMidwinter(date, south);
  const start = Date.UTC(date.getFullYear(), 0, 1);
  const day = (date.getTime() - start) / DAY;
  const autumn = south ? day > 60 && day < 150 : day > 250 && day < 335;
  const frost = 1 - ramp(0.12, 0.3, year);
  return {
    hour: date.getHours() + date.getMinutes() / 60,
    moonLit: (1 - Math.cos(age * Math.PI * 2)) / 2,
    waxing: age < 0.5,
    frost,
    snow: frost,
    leaves: autumn ? 1 : 0,
    blossom: (south ? day > 255 && day < 300 : day > 85 && day < 130) ? 1 : 0,
    wind: 0.3,
  };
}
