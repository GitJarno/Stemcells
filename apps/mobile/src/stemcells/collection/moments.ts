// Which feat or progression celebration gets its moment next on the phone across all connected
// machines. Keeps `nextMoment` for existing tests and adds `nextCelebration` for unified 3-tier
// delivery (no longer suppressed by background asks since top-anchored Liquid Glass clears them).

import {
  type Baseline,
  type Celebration,
  celebrationOf,
  type Collection,
  earnedIds,
  freshFeats,
} from "./kit";

export interface Moment {
  readonly environmentId: string;
  readonly featId: string;
}

export interface MachineCelebration {
  readonly environmentId: string;
  readonly celebration: Celebration;
}

export const momentKey = (moment: Moment): string => `${moment.environmentId}|${moment.featId}`;

export const celebrationKey = (item: MachineCelebration): string =>
  `${item.environmentId}|${item.celebration.id}`;

/**
 * The next classic feat to show, kept for existing callers/tests.
 */
export function nextMoment(
  collections: ReadonlyMap<string, Collection>,
  baselines: ReadonlyMap<string, Baseline>,
  waiting: ReadonlySet<string>,
  shown: ReadonlySet<string>,
): Moment | null {
  for (const [environmentId, collection] of collections) {
    if (waiting.has(environmentId)) continue;
    const baseline = baselines.get(environmentId)?.earned ?? earnedIds(collection);
    const next = freshFeats(baseline, collection).find(
      ({ feat }) => !shown.has(momentKey({ environmentId, featId: feat.id })),
    );
    if (next !== undefined) return { environmentId, featId: next.feat.id };
  }
  return null;
}

/**
 * The next unified 3-tier celebration across connected machines (Colony level-ups, Weekly Bloom
 * crowns, Weekly Energy, Autonomy moments, and classic Feats).
 */
export function nextCelebration(
  collections: ReadonlyMap<string, Collection>,
  baselines: ReadonlyMap<string, Baseline>,
  shown: ReadonlySet<string>,
  now: number = Date.now(),
): MachineCelebration | null {
  for (const [environmentId, collection] of collections) {
    const dismissed = new Set<string>();
    const prefix = `${environmentId}|`;
    for (const key of shown) {
      if (key.startsWith(prefix)) dismissed.add(key.slice(prefix.length));
    }
    const next = celebrationOf(
      null,
      baselines.get(environmentId) ?? null,
      collection,
      dismissed,
      now,
    );
    if (next !== null) return { environmentId, celebration: next };
  }
  return null;
}
