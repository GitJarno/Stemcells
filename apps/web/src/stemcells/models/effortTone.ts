// Effort's colour by how far along its scale a level sits, cool to hot, the same ramp on the Mac
// and the phone (no browser or React here). Any number of levels spreads over the whole ramp.

/** Cool blue, violet, orchid, orange, hot red: even stops from the least effort to the most. */
export const EFFORT_RAMP: readonly string[] = [
  "#3d7bfa",
  "#7c5cf6",
  "#c04fd8",
  "#f26f2c",
  "#e5243b",
];

/** Where level `index` of `count` sits on the scale: 0 the least, 1 the most. */
export function effortPosition(index: number, count: number): number {
  if (count < 2) return 0;
  return Math.min(1, Math.max(0, index / (count - 1)));
}

/** The ramp's colour at `t` (0 to 1) as `#rrggbb`, between its stops as a gradient draws it. */
export function effortTone(t: number): string {
  const span = EFFORT_RAMP.length - 1;
  const at = Math.min(1, Math.max(0, Number.isFinite(t) ? t : 0)) * span;
  const from = Math.min(Math.floor(at), span - 1);
  const mix = at - from;
  const a = channels(EFFORT_RAMP[from]!);
  const b = channels(EFFORT_RAMP[from + 1]!);
  return `#${a
    .map((value, index) =>
      Math.round(value + (b[index]! - value) * mix)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}

function channels(hex: string): number[] {
  return [1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16));
}
