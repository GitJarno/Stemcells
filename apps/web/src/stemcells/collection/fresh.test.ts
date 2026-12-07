import { expect, it } from "vite-plus/test";

import type { Collection, FeatState } from "../../../../../stemcells/ledger/feats.ts";
import { progressionOf } from "../../../../../stemcells/ledger/progression.ts";
import {
  baselineAfter,
  celebrationOf,
  earnedIds,
  freshFeats,
  momentOf,
  rungAbove,
  standings,
} from "./fresh.ts";
import { turns } from "./turns.ts";

const state = (id: string, earned: boolean): FeatState => ({
  id,
  have: earned ? 1 : 0,
  of: 1,
  earned: earned ? { at: "2026-10-23T09:00:00.000Z", threadId: "pip" } : null,
});

const collection = (earned: readonly string[], seen: readonly string[] = []): Collection => ({
  feats: ["landings-1", "landings-10", "merges-1", "cells-1000", "alone-120", "dazed-1"].map((id) =>
    state(id, earned.includes(id)),
  ),
  today: { day: "2026-10-23", landings: 0, merges: 0, cells: 0, aloneMs: 0, landed: [] },
  worn: {},
  seen,
  backfilled: true,
});

it("gives a moment to what was earned since the window's first read, the rarest first", () => {
  const baseline = earnedIds(collection(["landings-1"]));
  const now = collection(["landings-1", "merges-1", "cells-1000", "alone-120", "dazed-1"]);
  expect(freshFeats(baseline, now).map(({ feat }) => feat.id)).toEqual([
    "alone-120",
    "dazed-1",
    "cells-1000",
    "merges-1",
  ]);
});

it("gives none to a feat already shown, on this screen or another", () => {
  const now = collection(["merges-1", "cells-1000"], ["cells-1000"]);
  expect(freshFeats(new Set(), now).map(({ feat }) => feat.id)).toEqual(["merges-1"]);
});

it("keeps a feat's card up once it is noted seen, and moves on only when it is dismissed", () => {
  const shownAndSeen = collection(["merges-1", "cells-1000"], ["cells-1000"]);
  expect(momentOf("cells-1000", new Set(), shownAndSeen, new Set())?.feat.id).toBe("cells-1000");
  expect(momentOf(null, new Set(), shownAndSeen, new Set(["cells-1000"]))?.feat.id).toBe(
    "merges-1",
  );
  expect(momentOf(null, new Set(), shownAndSeen, new Set(["merges-1"]))).toBeUndefined();
});

it("names the rung above an earned one, and none above a ladder's top or a secret", () => {
  const now = collection(["landings-1", "alone-120", "dazed-1"]);
  const of = (id: string) => standings(now).find(({ feat }) => feat.id === id)!;
  expect(rungAbove(of("landings-1"), now)?.feat.id).toBe("landings-10");
  expect(rungAbove(of("alone-120"), now)).toBeNull();
  expect(rungAbove(of("dazed-1"), now)).toBeNull();
});

it("gives no card to what the ledger awards for the past while it still reads it", () => {
  const reading = { ...collection(["landings-1"]), backfilled: false };
  const more = { ...collection(["landings-1", "landings-10"]), backfilled: false };
  const full = collection(["landings-1", "landings-10", "merges-1"]);
  // Each read starts over until one says the past is in; that one is kept.
  let baseline = baselineAfter(null, reading);
  baseline = baselineAfter(baseline, more);
  expect(freshFeats(baseline.earned, more)).toEqual([]);
  baseline = baselineAfter(baseline, full);
  expect(freshFeats(baseline.earned, full)).toEqual([]);
  const later = collection(["landings-1", "landings-10", "merges-1", "alone-120"]);
  expect(baselineAfter(baseline, later)).toBe(baseline);
  expect(freshFeats(baseline.earned, later).map(({ feat }) => feat.id)).toEqual(["alone-120"]);
});

it("takes no read that ran while a change was on its way", () => {
  const order = turns();
  const before = order.read();
  const arrived = order.change();
  const during = order.read();
  expect(before()).toBe(false);
  arrived();
  // Both began before the machine had the change: either may answer with what it replaced.
  expect(before()).toBe(false);
  expect(during()).toBe(false);
  const after = order.read();
  expect(after()).toBe(true);
  // A second change on its way holds back the read that followed the first.
  const second = order.change();
  expect(after()).toBe(false);
  second();
  expect(order.read()()).toBe(true);
});

it("prioritizes Colony level-ups over minor moments and consolidates while-you-were-away milestones", () => {
  const now = Date.UTC(2026, 11, 7, 16, 0, 0);
  const recent = new Date(now - 60_000).toISOString();
  const baseProg = progressionOf([], null, now);
  const withNotices: Collection = {
    ...collection(["landings-1"], ["landings-1"]),
    progression: {
      ...baseProg,
      notices: [
        {
          id: "colony:antigravity:lv2",
          tier: "base",
          kind: "colony-level",
          at: recent,
          threadId: "pip",
          driver: "antigravity",
          value: 2,
          secondary: 1,
        },
        {
          id: "week-burn:2026-12-07:75",
          tier: "milestone",
          kind: "weekly-burn",
          at: recent,
          threadId: "pip",
          driver: "antigravity",
          value: 75,
          secondary: 80,
        },
      ],
    },
  };

  // On cold return with seen history, 2 unseen Tier 2/3 notices consolidate into one rollup.
  const baseline = baselineAfter(null, withNotices);
  const rollup = celebrationOf(null, baseline, withNotices, new Set(), now);
  expect(rollup?.kind).toBe("rollup");
  if (rollup?.kind === "rollup") {
    expect(rollup.count).toBe(2);
    expect(rollup.top.id).toBe("colony:antigravity:lv2");
  }

  // A live notice earned after baseline surfaces directly.
  const emptyBaseline = baselineAfter(null, {
    ...collection(["landings-1"], ["landings-1"]),
    progression: baseProg,
  });
  const live = celebrationOf(null, emptyBaseline, withNotices, new Set(), now);
  expect(live?.kind).toBe("notice");
  expect(live?.id).toBe("colony:antigravity:lv2");
});
