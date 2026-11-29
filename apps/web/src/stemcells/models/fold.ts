// A track whose names don't all fit whole folds, the same on the Mac and the phone: as many
// families as fit in equal segments, in order with the lit one among them, and a round "+N" beside
// the track whose menu holds the rest. Every line stays one track of one height. Pure; each side
// measures its own names.

export interface Fold<T> {
  readonly shown: readonly T[];
  /** Behind the "+N"; empty when every family fits. */
  readonly rest: readonly T[];
}

/**
 * `fits(shown, folded)`: whether each of `shown` keeps its whole name in an equal share of the
 * track, which gives up the "+N"'s room when `folded`. One family always shows, cut if it must.
 */
export function foldLine<T>(
  items: readonly T[],
  lit: number,
  fits: (shown: readonly T[], folded: boolean) => boolean,
): Fold<T> {
  if (items.length <= 1 || fits(items, false)) return { shown: items, rest: [] };
  let count = items.length - 1;
  let shown = inSight(items, lit, count);
  while (count > 1 && !fits(shown, true)) {
    count -= 1;
    shown = inSight(items, lit, count);
  }
  return { shown, rest: items.filter((item) => !shown.includes(item)) };
}

/** The first `count`, the lit one taking the last place when it stands past them. */
function inSight<T>(items: readonly T[], lit: number, count: number): readonly T[] {
  return lit >= count ? [...items.slice(0, count - 1), items[lit]!] : items.slice(0, count);
}
