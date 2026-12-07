// Which feats and progression notices get a moment: earned while open (or freshly arrived
// since last visit), prioritized by tier. Historical backfill stays quiet in Collection.

import type { Collection, Rarity } from "../../../../../stemcells/ledger/feats.ts";
import { laddersOf, type Standing, standingsOf } from "../../../../../stemcells/ledger/ladders.ts";
import type { NoticeTier, ProgressionNotice } from "../../../../../stemcells/ledger/progression.ts";

const RANK: Readonly<Record<Rarity, number>> = { legendary: 0, secret: 1, rare: 2, common: 3 };
const TIER_RANK: Readonly<Record<NoticeTier, number>> = { base: 0, milestone: 1, moment: 2 };
const RECENT_AWAY_MS = 24 * 60 * 60 * 1000;

export type { Standing };

export type Celebration =
  | {
      readonly kind: "feat";
      readonly id: string;
      readonly tier: NoticeTier;
      readonly standing: Standing;
      readonly next: Standing | null;
    }
  | {
      readonly kind: "notice";
      readonly id: string;
      readonly tier: NoticeTier;
      readonly notice: ProgressionNotice;
    }
  | {
      readonly kind: "rollup";
      readonly id: string;
      readonly tier: NoticeTier;
      readonly count: number;
      readonly top: ProgressionNotice;
      readonly ids: ReadonlyArray<string>;
    };

/** Every feat with how it stands, in the catalogue's order. */
export const standings = (collection: Collection): Standing[] => standingsOf(collection.feats);

/** The ids of the feats earned. */
export const earnedIds = (collection: Collection): Set<string> =>
  new Set(collection.feats.filter((state) => state.earned !== null).map((state) => state.id));

/** The ids of progression notices present on this read. */
const noticeIds = (collection: Collection): Set<string> =>
  new Set((collection.progression?.notices ?? []).map((notice) => notice.id));

/** What was earned when a collection was first read in full: none of it gets a card. */
export interface Baseline {
  readonly earned: ReadonlySet<string>;
  readonly notices?: ReadonlySet<string>;
  /** False while the ledger still reads the chats from before it: the next read starts over. */
  readonly settled: boolean;
}

/** The baseline once `next` is read: taken again each read until the ledger holds the past, then kept. */
export const baselineAfter = (before: Baseline | null, next: Collection): Baseline =>
  before !== null && before.settled
    ? before
    : { earned: earnedIds(next), notices: noticeIds(next), settled: next.backfilled };

/**
 * The feats earned now that weren't at `baseline` (the window's first read) and haven't been
 * shown to the person: the rarest first, then in the catalogue's order.
 */
export function freshFeats(baseline: ReadonlySet<string>, collection: Collection): Standing[] {
  const seen = new Set(collection.seen);
  return standings(collection)
    .filter(
      ({ feat, state }) => state.earned !== null && !baseline.has(feat.id) && !seen.has(feat.id),
    )
    .sort((a, b) => RANK[a.feat.rarity] - RANK[b.feat.rarity]);
}

/**
 * The feat a card shows: the one `showing`, for as long as it stands earned (noting it seen
 * never takes its own card down), else the next fresh one the person hasn't `dismissed`.
 */
export function momentOf(
  showing: string | null,
  baseline: ReadonlySet<string>,
  collection: Collection,
  dismissed: ReadonlySet<string>,
): Standing | undefined {
  if (showing === null)
    return freshFeats(baseline, collection).find(({ feat }) => !dismissed.has(feat.id));
  return standings(collection).find(
    ({ feat, state }) => feat.id === showing && state.earned !== null,
  );
}

/** The rung above `standing` on its ladder, when it isn't earned yet: what a card puts in view next. */
export function rungAbove(standing: Standing, collection: Collection): Standing | null {
  const ladder = laddersOf(collection.feats).find((each) => each.measure === standing.feat.measure);
  const above = ladder?.rungs.find(({ feat }) => feat.of > standing.feat.of);
  return above === undefined || above.state.earned !== null ? null : above;
}

const featTierOf = (rarity: Rarity): NoticeTier =>
  rarity === "legendary"
    ? "base"
    : rarity === "rare" || rarity === "secret"
      ? "milestone"
      : "moment";

/**
 * Unified celebration selector combining classic feats and four-horizon progression notices.
 * Live earnings fire immediately; unseen Tier 2/3 notices earned in the last 24h on an
 * already-visited machine consolidate into one clean "While you were away" rollup pill.
 */
export function celebrationOf(
  showing: Celebration | null,
  baseline: Baseline | null,
  collection: Collection,
  dismissed: ReadonlySet<string>,
  now: number = Date.now(),
): Celebration | null {
  if (showing !== null) return showing;
  if (!collection.backfilled) return null;

  const baseEarned = baseline?.earned ?? earnedIds(collection);
  const baseNotices = baseline?.notices ?? noticeIds(collection);
  const seen = new Set(collection.seen);
  const allNotices = collection.progression?.notices ?? [];

  // 1. Live feats + live progression notices earned since the window opened.
  const liveFeats: Celebration[] = freshFeats(baseEarned, collection)
    .filter(({ feat }) => !dismissed.has(feat.id))
    .map((standing) => ({
      kind: "feat",
      id: standing.feat.id,
      tier: featTierOf(standing.feat.rarity),
      standing,
      next: rungAbove(standing, collection),
    }));

  const liveNotices: Celebration[] = allNotices
    .filter((n) => !baseNotices.has(n.id) && !seen.has(n.id) && !dismissed.has(n.id))
    .map((notice) => ({ kind: "notice", id: notice.id, tier: notice.tier, notice }));

  const live = [...liveNotices, ...liveFeats].sort((a, b) => TIER_RANK[a.tier] - TIER_RANK[b.tier]);
  if (live[0] !== undefined) return live[0];

  // 2. While-you-were-away rollup: only on machines that have seen Collection before, for recent
  // Tier 2/3 milestones arrived within the last 24h while the app was closed.
  if (collection.seen.length > 0) {
    const away = allNotices.filter((n) => {
      if (n.tier === "moment" || seen.has(n.id) || dismissed.has(n.id)) return false;
      const ms = Date.parse(n.at);
      return !Number.isNaN(ms) && now - ms <= RECENT_AWAY_MS;
    });
    if (away.length === 1) {
      const only = away[0]!;
      return { kind: "notice", id: only.id, tier: only.tier, notice: only };
    }
    if (away.length >= 2) {
      const top = away[0]!;
      const rollupId = `rollup:${away.map((n) => n.id).join(",")}`;
      if (!dismissed.has(rollupId)) {
        return {
          kind: "rollup",
          id: rollupId,
          tier: top.tier,
          count: away.length,
          top,
          ids: away.map((n) => n.id),
        };
      }
    }
  }

  return null;
}
