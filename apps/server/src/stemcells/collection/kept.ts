// What the person keeps beside the feats: what each Cell wears by their choice, Colony-pinned
// pieces, the feats/notices they have been shown, and the deeds a screen told of. The feats and
// progression themselves are never kept: they are worked out from the ledger when asked.

import * as Schema from "effect/Schema";

import {
  type Deed,
  type DeedTold,
  FEATS,
  type FeatState,
  unlockedPieces,
} from "../../../../../stemcells/ledger/feats.ts";

const Told = Schema.Struct({ at: Schema.String, threadId: Schema.NullOr(Schema.String) });

export const Kept = Schema.Struct({
  worn: Schema.Record(Schema.String, Schema.Array(Schema.String)),
  baseWorn: Schema.optionalKey(Schema.Record(Schema.String, Schema.Array(Schema.String))),
  seen: Schema.Array(Schema.String),
  deeds: Schema.Struct({
    dazed: Schema.optionalKey(Told),
    tossed: Schema.optionalKey(Told),
    stroked: Schema.optionalKey(Told),
  }),
});
export type Kept = typeof Kept.Type;

export const EMPTY: Kept = { worn: {}, seen: [], deeds: {} };

/** A Cell or Colony wears at most this many chosen things: one a slot. */
export const MOST_WORN = 4;
/** Cap on stored seen IDs so `collection.json` stays compact over years of weekly notices. */
const MAX_SEEN = 500;

const KNOWN = new Set(FEATS.map((feat) => feat.id));
const NOTICE_PREFIXES = [
  "colony:",
  "bloom:",
  "week-burn:",
  "week-tokens:",
  "phoenix:",
  "redline:",
  "ghost:",
  "bullseye:",
  "pocket:",
  "relay:",
] as const;

const isKnownSeenId = (id: string): boolean =>
  KNOWN.has(id) || NOTICE_PREFIXES.some((prefix) => id.startsWith(prefix));

/**
 * Dresses the Cell `threadId` in `worn`, or gives it back its own look (none). Null when a
 * piece isn't one the feats earned so far unlock: the wardrobe holds only what was earned.
 */
export function wear(
  kept: Kept,
  feats: ReadonlyArray<FeatState>,
  threadId: string,
  worn: ReadonlyArray<string>,
): Kept | null {
  const unlocked = unlockedPieces(feats);
  const chosen = [...new Set(worn)];
  if (chosen.length > MOST_WORN || chosen.some((id) => !unlocked.has(id))) return null;
  const { [threadId]: _before, ...others } = kept.worn;
  return { ...kept, worn: chosen.length === 0 ? others : { ...others, [threadId]: chosen } };
}

/**
 * Pins unlocked pieces `worn` to a provider's Colony so its signature look persists past
 * individual Cells. Null when any piece isn't unlocked yet.
 */
export function pinBase(
  kept: Kept,
  feats: ReadonlyArray<FeatState>,
  driver: string,
  worn: ReadonlyArray<string>,
): Kept | null {
  const unlocked = unlockedPieces(feats);
  const chosen = [...new Set(worn)];
  if (chosen.length > MOST_WORN || chosen.some((id) => !unlocked.has(id))) return null;
  const current = kept.baseWorn ?? {};
  const { [driver]: _before, ...others } = current;
  const nextBaseWorn = chosen.length === 0 ? others : { ...others, [driver]: chosen };
  return Object.keys(nextBaseWorn).length === 0
    ? { worn: kept.worn, seen: kept.seen, deeds: kept.deeds }
    : { ...kept, baseWorn: nextBaseWorn };
}

/** Notes that these feats or progression notices have been shown; unknown ids are dropped. */
export function see(kept: Kept, ids: ReadonlyArray<string>): Kept {
  const fresh = [...new Set(ids)].filter((id) => isKnownSeenId(id) && !kept.seen.includes(id));
  if (fresh.length === 0) return kept;
  const merged = [...kept.seen, ...fresh];
  return { ...kept, seen: merged.length > MAX_SEEN ? merged.slice(-MAX_SEEN) : merged };
}

/** Keeps a deed the first time it is told: the first telling stands. */
export function tell(kept: Kept, deed: Deed, told: DeedTold): Kept {
  return kept.deeds[deed] === undefined
    ? { ...kept, deeds: { ...kept.deeds, [deed]: told } }
    : kept;
}
