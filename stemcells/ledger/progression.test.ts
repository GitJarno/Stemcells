// oxlint-disable effecttsgo/global-date -- Calendar fixtures use absolute dates.
import { describe, expect, it } from "vite-plus/test";

import type { Fact } from "./facts.ts";
import {
  COLONY_LEVEL_XP,
  colonyLevelOf,
  colonyXpOf,
  progressionOf,
  type ProgressionTelemetry,
  weekStartOf,
} from "./progression.ts";
import {
  bytesWords,
  colonyIdentityOf,
  goalTitle,
  noticeCopy,
  stageNameOf,
  strainLabel,
  tokenWords,
  usdWords,
} from "../words/progression.ts";

const NOW = Date.UTC(2026, 11, 7, 16, 0, 0); // Monday 2026-12-07
const ISO = (offsetMs = 0) => new Date(NOW + offsetMs).toISOString();

describe("progression engine", () => {
  it("caps raw Energy XP at 50% of total Colony XP so idle token burn cannot level a Colony alone", () => {
    const empty = colonyXpOf({
      landings: 0,
      merges: 0,
      settled: 0,
      oneShotSettled: 0,
      aloneMs: 0,
      tokens: 1_000_000_000,
      costUsd: 5000,
    });
    expect(empty.yield).toBe(0);
    expect(empty.energy).toBe(60);
    expect(empty.total).toBe(60);

    const balanced = colonyXpOf({
      landings: 20,
      merges: 5,
      settled: 10,
      oneShotSettled: 8,
      aloneMs: 120 * 60_000,
      tokens: 500_000_000,
      costUsd: 400,
    });
    expect(balanced.energy).toBeLessThanOrEqual(balanced.yield);
    expect(balanced.total).toBe(balanced.yield + balanced.energy);
  });

  it("evolves Colonies across all 10 stages and continues into infinite Paragon Apex stages", () => {
    expect(colonyLevelOf(0).level).toBe(1);
    expect(stageNameOf(1)).toBe("Spore");
    expect(colonyLevelOf(COLONY_LEVEL_XP[6]!).level).toBe(7);
    expect(stageNameOf(7)).toBe("Spire");
    expect(colonyLevelOf(COLONY_LEVEL_XP[9]!).level).toBe(10);
    expect(stageNameOf(10)).toBe("Apex");
    const paragon = colonyLevelOf(COLONY_LEVEL_XP[9]! + 2500);
    expect(paragon.level).toBe(11);
    expect(paragon.stage).toBe(9);
    expect(stageNameOf(11)).toBe("Apex II");
  });

  it("derives Colonies, Weekly Bloom crown, Model Strain deltas, Autonomy rates, Limits, and Goal-Gradient In Reach", () => {
    const facts: Fact[] = [
      {
        key: "born:t1",
        kind: "born",
        threadId: "t1",
        at: ISO(-3_600_000),
        data: { name: "Floof", driver: "antigravity", projectId: "p1" },
      },
      {
        key: "landed:r1",
        kind: "landed",
        threadId: "t1",
        at: ISO(-1_800_000),
        data: { runId: "r1", ms: 20 * 60_000, aloneMs: 20 * 60_000, asks: 0, closeOut: "done" },
      },
      { key: "settled:t1:1", kind: "settled", threadId: "t1", at: ISO(-1_200_000), data: {} },
      {
        key: "merged:t1:1",
        kind: "merged",
        threadId: "t1",
        at: ISO(-1_500_000),
        data: { number: 12 },
      },
      {
        key: "born:t2",
        kind: "born",
        threadId: "t2",
        at: ISO(-10 * 24 * 3_600_000),
        data: { name: "Sploot", driver: "claudeAgent", projectId: "p1" },
      },
      {
        key: "landed:r2",
        kind: "landed",
        threadId: "t2",
        at: ISO(-9 * 24 * 3_600_000),
        data: { runId: "r2", ms: 15 * 60_000, aloneMs: 12 * 60_000, asks: 1, closeOut: "done" },
      },
      {
        key: "settled:t2:1",
        kind: "settled",
        threadId: "t2",
        at: ISO(-9 * 24 * 3_600_000),
        data: {},
      },
    ];

    const telemetry: ProgressionTelemetry = {
      spend: [
        {
          driver: "antigravity",
          model: "gemini-4-neon",
          tokens: 80_000_000,
          costUsd: 140,
          period: "all",
        },
        {
          driver: "antigravity",
          model: "gemini-4-neon",
          tokens: 60_000_000,
          costUsd: 135,
          period: "week",
        },
        {
          driver: "antigravity",
          model: "gemini-4-neon",
          tokens: 25_000_000,
          costUsd: 40,
          period: "today",
        },
        {
          driver: "claudeAgent",
          model: "claude-opus-4-6",
          tokens: 500_000_000,
          costUsd: 900,
          period: "all",
        },
        {
          driver: "claudeAgent",
          model: "claude-opus-4-6",
          tokens: 10_000_000,
          costUsd: 20,
          period: "week",
        },
      ],
      messages: {
        all: { mac: 60, mobile: 40, other: 0 },
        week: { mac: 12, mobile: 8, other: 0 },
      },
      threads: [
        {
          threadId: "t1",
          driver: "antigravity",
          model: "gemini-4-neon",
          bornSurface: "mac",
          surfaces: ["mac", "mobile"],
          asks: 0,
          answered: 0,
          settledAfterAnswer: false,
          settledAt: ISO(-1_200_000),
          oneShotSettled: true,
          pocketClosed: true,
          relayHandoff: true,
        },
        {
          threadId: "t2",
          driver: "claudeAgent",
          model: "claude-opus-4-6",
          bornSurface: "mac",
          surfaces: ["mac"],
          asks: 1,
          answered: 1,
          settledAfterAnswer: true,
          settledAt: ISO(-9 * 24 * 3_600_000),
          oneShotSettled: false,
          pocketClosed: false,
          relayHandoff: false,
        },
      ],
      limits: {
        allHits: 3,
        weekHits: 1,
        lastHitAt: ISO(-900_000),
        lastHitThreadId: "t1",
        lastHitDriver: "antigravity",
        allPhoenix: 2,
        weekPhoenix: 1,
        lastPhoenixAt: ISO(-600_000),
        lastPhoenixThreadId: "t1",
        lastPhoenixDriver: "antigravity",
      },
      disk: { movedBytes: 12 * 1024 * 1024 * 1024, movedFolders: 1 },
    };

    const p = progressionOf(facts, telemetry, NOW);

    // Antigravity leads this week even though Claude had bigger past tokens.
    expect(p.colonies[0]?.driver).toBe("antigravity");
    expect(p.colonies[0]?.crowned).toBe(true);
    expect(p.colonies[0]?.leadingToday).toBe(true);
    expect(p.weekly.crownedDriver).toBe("antigravity");

    // Weekly burn crossed $150 ($135 + $20 = $155) -> next tier $300
    expect(p.weekly.costUsd).toBe(155);
    expect(p.weekly.currentBurnUsd).toBe(150);
    expect(p.weekly.nextBurnUsd).toBe(300);

    // Model strain profiles ready for Neon vs. Opus visual delta comparison
    expect(p.models.map((m) => m.model)).toEqual(["gemini-4-neon", "claude-opus-4-6"]);
    expect(p.models[0]?.oneShotRate).toBe(1);
    expect(p.models[1]?.bullseyeRate).toBe(1);

    // Autonomy & Surface Split
    expect(p.autonomy.oneShotSettled).toBe(1);
    expect(p.autonomy.bullseyeAnswers).toBe(1);
    expect(p.autonomy.pocketCloses).toBe(1);
    expect(p.autonomy.relayHandoffs).toBe(1);
    expect(p.weekly.macShare).toBeCloseTo(0.6);
    expect(p.weekly.mobileShare).toBeCloseTo(0.4);

    // Hangar care quiet honors
    expect(p.care.springClean).toBe(true);
    expect(p.care.externalDock).toBe(true);

    // Goal-gradient surfaces up to 3 closest goals across horizons
    expect(p.inReach.length).toBeGreaterThan(0);
    expect(p.inReach.length).toBeLessThanOrEqual(3);
    expect(goalTitle(p.inReach[0]!)).not.toBe("");

    // Unified 3-tier notices include Colony level, Bloom crown, Weekly burn, Phoenix, Ghost flight, Bullseye
    const kinds = p.notices.map((n) => n.kind);
    expect(kinds).toContain("colony-level");
    expect(kinds).toContain("bloom-crown");
    expect(kinds).toContain("weekly-burn");
    expect(kinds).toContain("phoenix");
    expect(kinds).toContain("ghost-flight");
    expect(kinds).toContain("bullseye");

    for (const notice of p.notices) {
      const copy = noticeCopy(notice, "Floof");
      expect(copy.title.length).toBeGreaterThan(0);
      expect(copy.eyebrow.length).toBeGreaterThan(0);
    }
  });

  it("formats words cleanly without Intl", () => {
    expect(strainLabel("gemini-4-neon")).toBe("Neon");
    expect(strainLabel("claude-opus-4-6")).toBe("Opus 4.6");
    expect(colonyIdentityOf("antigravity").habitat).toBe("Prism Lattice");
    expect(usdWords(284.4)).toBe("$284");
    expect(usdWords(1420)).toBe("$1.4k");
    expect(tokenWords(142_000_000)).toBe("142M");
    expect(tokenWords(1_800_000_000)).toBe("1.8B");
    expect(bytesWords(12.5 * 1024 ** 3)).toBe("12.5 GB");
    expect(weekStartOf(NOW).iso).toBe("2026-12-07");
  });
});
