// oxlint-disable effecttsgo/global-date -- weeks and days follow the machine's own calendar, and the phone bundles this file too.

// Four-horizon progression engine: Living Colonies (provider hubs), Weekly Cycles,
// Autonomy & Surface telemetry, smooth Mastery Pillars, Goal-Gradient "In Reach",
// and unified 3-tier notification notices. Pure and Hermes-safe: no `toSorted`, no `Intl`.

import type { Fact } from "./facts.ts";
import type { Local } from "./feats.ts";

const MINUTE = 60_000;
const GIB = 1024 * 1024 * 1024;

export type Surface = "mac" | "mobile" | "other";

export interface SurfaceCounts {
  readonly mac: number;
  readonly mobile: number;
  readonly other: number;
}

export interface SpendSlice {
  readonly driver: string;
  readonly model: string | null;
  readonly tokens: number;
  readonly costUsd: number;
  readonly period: "all" | "week" | "today";
}

export interface ThreadTelemetry {
  readonly threadId: string;
  readonly driver: string | null;
  readonly model: string | null;
  readonly bornSurface: Surface;
  readonly surfaces: ReadonlyArray<Surface>;
  readonly asks: number;
  readonly answered: number;
  readonly settledAfterAnswer: boolean;
  readonly settledAt: string | null;
  readonly oneShotSettled: boolean;
  readonly pocketClosed: boolean;
  readonly relayHandoff: boolean;
}

/** Per-model strain efficiency & autonomy profile for visual model-vs-model delta comparisons. */
export interface ModelProfile {
  readonly model: string;
  readonly driver: string;
  readonly tokens: number;
  readonly costUsd: number;
  readonly weekTokens: number;
  readonly weekCostUsd: number;
  readonly cells: number;
  readonly settled: number;
  readonly oneShotSettled: number;
  readonly oneShotRate: number | null;
  readonly askedSettled: number;
  readonly bullseyeAnswers: number;
  readonly bullseyeRate: number | null;
  readonly avgAloneMin: number | null;
  readonly avgAsks: number | null;
  readonly merges: number;
  readonly costPerSettledUsd: number | null;
  /** Composite 0..100 autonomy bar score combining zero-ask, bullseye, and solo endurance. */
  readonly autonomyScore: number;
}

export interface LimitTelemetry {
  readonly allHits: number;
  readonly weekHits: number;
  readonly lastHitAt: string | null;
  readonly lastHitThreadId: string | null;
  readonly lastHitDriver: string | null;
  readonly allPhoenix: number;
  readonly weekPhoenix: number;
  readonly lastPhoenixAt: string | null;
  readonly lastPhoenixThreadId: string | null;
  readonly lastPhoenixDriver: string | null;
}

export interface DiskTelemetry {
  readonly movedBytes: number;
  readonly movedFolders: number;
}

/** Read-only server telemetry snapshot fed into the pure progression deriver. */
export interface ProgressionTelemetry {
  readonly spend: ReadonlyArray<SpendSlice>;
  readonly messages: {
    readonly all: SurfaceCounts;
    readonly week: SurfaceCounts;
  };
  readonly threads: ReadonlyArray<ThreadTelemetry>;
  readonly limits: LimitTelemetry;
  readonly disk: DiskTelemetry;
}

export interface ColonyModel {
  readonly model: string;
  readonly tokens: number;
  readonly share: number;
}

/** One provider's living Colony and its morphogenetic growth state. */
export interface Colony {
  readonly driver: string;
  /** 1-based Colony stage; grows past 10 as Paragon stages (11 = Apex II, ...). */
  readonly level: number;
  /** Visual silhouette tier clamped to 0..9. */
  readonly stage: number;
  readonly xp: number;
  readonly intoLevel: number;
  readonly levelSpan: number;
  readonly progress: number;
  readonly energyXp: number;
  readonly yieldXp: number;
  readonly tokens: number;
  readonly costUsd: number;
  readonly weekTokens: number;
  readonly weekCostUsd: number;
  readonly weekXp: number;
  readonly todayTokens: number;
  readonly landings: number;
  readonly merges: number;
  readonly settled: number;
  readonly oneShotSettled: number;
  readonly aloneMs: number;
  readonly topModel: string | null;
  readonly models: ReadonlyArray<ColonyModel>;
  /** Leading Colony in the current week's Bloom. */
  readonly crowned: boolean;
  /** Leading Colony by today's energy. */
  readonly leadingToday: boolean;
  readonly lastAt: string | null;
  readonly lastThreadId: string | null;
}

export type AutonomyGrade = "S" | "A" | "B";

export interface WeeklyCycle {
  readonly weekStart: string;
  readonly costUsd: number;
  readonly tokens: number;
  readonly burnTierIndex: number;
  readonly currentBurnUsd: number | null;
  readonly nextBurnUsd: number | null;
  readonly burnProgress: number;
  readonly tokenTierIndex: number;
  readonly currentTokens: number | null;
  readonly nextTokens: number | null;
  readonly tokenProgress: number;
  readonly settled: number;
  readonly oneShotSettled: number;
  readonly oneShotRate: number | null;
  readonly askedSettled: number;
  readonly bullseyeAnswers: number;
  readonly bullseyeRate: number | null;
  readonly autonomyGrade: AutonomyGrade | null;
  readonly messages: SurfaceCounts;
  readonly macShare: number | null;
  readonly mobileShare: number | null;
  readonly pocketCloses: number;
  readonly relayHandoffs: number;
  readonly limitHits: number;
  readonly phoenixLandings: number;
  readonly crownedDriver: string | null;
}

export interface AutonomyOverview {
  readonly settled: number;
  readonly oneShotSettled: number;
  readonly oneShotRate: number | null;
  readonly askedSettled: number;
  readonly bullseyeAnswers: number;
  readonly bullseyeRate: number | null;
  readonly messages: SurfaceCounts;
  readonly totalMessages: number;
  readonly tokensPerMessage: number | null;
  readonly messagesPerSettled: number | null;
  readonly pocketCloses: number;
  readonly relayHandoffs: number;
  readonly limitHits: number;
  readonly phoenixLandings: number;
  readonly totalCostUsd: number;
  readonly totalTokens: number;
}

export interface HangarCare {
  readonly movedBytes: number;
  readonly movedFolders: number;
  readonly springClean: boolean;
  readonly externalDock: boolean;
}

export type PillarId = "autonomy" | "command" | "reactor";

export type MasteryUnit = "count" | "usd" | "tokens" | "minutes";

export interface MasteryLadder {
  readonly id: string;
  readonly pillar: PillarId;
  readonly unit: MasteryUnit;
  readonly have: number;
  readonly rungs: ReadonlyArray<number>;
  readonly earned: number;
  readonly next: number | null;
  readonly reach: number;
}

export interface MasteryPillar {
  readonly id: PillarId;
  readonly earned: number;
  readonly of: number;
  readonly ladders: ReadonlyArray<MasteryLadder>;
}

export type GoalHorizon = "weekly" | "colony" | "mastery";

export interface GoalInReach {
  readonly id: string;
  readonly horizon: GoalHorizon;
  readonly driver: string | null;
  readonly have: number;
  readonly of: number;
  readonly unit: MasteryUnit | "xp";
  readonly progress: number;
  /** Semantic code read by `stemcells/words/progression.ts`. */
  readonly code: string;
  readonly param: number | string | null;
}

export type NoticeTier = "moment" | "milestone" | "base";

export type NoticeKind =
  | "ghost-flight"
  | "bullseye"
  | "pocket-close"
  | "relay-handoff"
  | "redline"
  | "phoenix"
  | "weekly-burn"
  | "weekly-tokens"
  | "colony-level"
  | "bloom-crown";

/** A progression celebration ready for the unified Duo & Mac notification pipe. */
export interface ProgressionNotice {
  readonly id: string;
  readonly tier: NoticeTier;
  readonly kind: NoticeKind;
  readonly at: string;
  readonly threadId: string | null;
  readonly driver: string | null;
  readonly value: number;
  readonly secondary: number | null;
}

export interface Progression {
  readonly colonies: ReadonlyArray<Colony>;
  readonly models: ReadonlyArray<ModelProfile>;
  readonly weekly: WeeklyCycle;
  readonly autonomy: AutonomyOverview;
  readonly care: HangarCare;
  readonly inReach: ReadonlyArray<GoalInReach>;
  readonly pillars: ReadonlyArray<MasteryPillar>;
  readonly notices: ReadonlyArray<ProgressionNotice>;
}

/** Colony level thresholds (Lv. 1 = 0 XP .. Lv. 10 = 7,000 XP); beyond Lv. 10 every +2,500 XP is a Paragon stage. */
export const COLONY_LEVEL_XP: ReadonlyArray<number> = [
  0, 60, 180, 400, 750, 1300, 2100, 3200, 4800, 7000,
];
export const PARAGON_STEP_XP = 2500;

/** Weekly API-equivalent value milestones (USD), resetting cleanly every Monday. */
export const WEEKLY_BURN_USD: ReadonlyArray<number> = [25, 75, 150, 300, 500, 1000, 2500];

/** Weekly token burn milestones, resetting cleanly every Monday. */
export const WEEKLY_TOKENS: ReadonlyArray<number> = [
  10_000_000, 50_000_000, 150_000_000, 500_000_000, 1_000_000_000, 5_000_000_000,
];

/** Smooth √-spaced mastery ladders (no 10× achievement deserts). */
const PILLAR_DEFS: ReadonlyArray<{
  readonly id: string;
  readonly pillar: PillarId;
  readonly unit: MasteryUnit;
  readonly rungs: ReadonlyArray<number>;
}> = [
  { id: "one-shot", pillar: "autonomy", unit: "count", rungs: [1, 5, 15, 40, 100, 250, 500] },
  { id: "bullseye", pillar: "autonomy", unit: "count", rungs: [1, 5, 20, 50, 150] },
  { id: "solo-flight", pillar: "autonomy", unit: "minutes", rungs: [10, 25, 45, 60, 120, 240] },
  { id: "merges", pillar: "command", unit: "count", rungs: [1, 5, 15, 40, 100, 250, 500, 1000] },
  { id: "pocket-close", pillar: "command", unit: "count", rungs: [1, 5, 20, 50, 150, 400] },
  { id: "relay-handoff", pillar: "command", unit: "count", rungs: [1, 5, 25, 100] },
  {
    id: "lifetime-usd",
    pillar: "reactor",
    unit: "usd",
    rungs: [100, 500, 1000, 2500, 5000, 10_000, 25_000],
  },
  {
    id: "lifetime-tokens",
    pillar: "reactor",
    unit: "tokens",
    rungs: [50_000_000, 250_000_000, 1_000_000_000, 5_000_000_000, 25_000_000_000],
  },
  { id: "redlines", pillar: "reactor", unit: "count", rungs: [1, 5, 15, 40, 100] },
  { id: "phoenix", pillar: "reactor", unit: "count", rungs: [1, 5, 20, 50] },
];

const ZERO_SURFACES: SurfaceCounts = { mac: 0, mobile: 0, other: 0 };

const pad = (n: number) => String(n).padStart(2, "0");

function localOf(ms: number): Local {
  const d = new Date(ms);
  return {
    day: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    hour: d.getHours(),
  };
}

/** Local Monday `YYYY-MM-DD` and epoch ms at 00:00 local for the week containing `now`. */
export function weekStartOf(now: number): { readonly iso: string; readonly ms: number } {
  const d = new Date(now);
  const offset = (d.getDay() + 6) % 7;
  const monday = new Date(d.getFullYear(), d.getMonth(), d.getDate() - offset);
  return {
    iso: `${monday.getFullYear()}-${pad(monday.getMonth() + 1)}-${pad(monday.getDate())}`,
    ms: monday.getTime(),
  };
}

/** Converts total Colony XP into 1-based level, clamped visual stage 0..9, and progress within level. */
export function colonyLevelOf(xp: number): {
  readonly level: number;
  readonly stage: number;
  readonly intoLevel: number;
  readonly levelSpan: number;
  readonly progress: number;
} {
  const clean = Math.max(0, Math.floor(xp));
  const lastIndex = COLONY_LEVEL_XP.length - 1;
  const maxBase = COLONY_LEVEL_XP[lastIndex]!;
  if (clean >= maxBase) {
    const over = clean - maxBase;
    const paragon = Math.floor(over / PARAGON_STEP_XP);
    const intoLevel = over % PARAGON_STEP_XP;
    return {
      level: COLONY_LEVEL_XP.length + paragon,
      stage: lastIndex,
      intoLevel,
      levelSpan: PARAGON_STEP_XP,
      progress: intoLevel / PARAGON_STEP_XP,
    };
  }
  let idx = 0;
  for (let i = 0; i < COLONY_LEVEL_XP.length; i += 1) {
    if (clean >= COLONY_LEVEL_XP[i]!) idx = i;
  }
  const from = COLONY_LEVEL_XP[idx]!;
  const to = COLONY_LEVEL_XP[idx + 1]!;
  const span = Math.max(1, to - from);
  const into = clean - from;
  return {
    level: idx + 1,
    stage: idx,
    intoLevel: into,
    levelSpan: span,
    progress: Math.min(1, into / span),
  };
}

/**
 * Anti-grind 3-pillar Colony XP: Yield & Autonomy fuel real progress; raw Energy (tokens/USD)
 * is capped at 50% of total XP once past Lv. 1 so idle token burn never levels a Colony alone.
 */
export function colonyXpOf(input: {
  readonly landings: number;
  readonly merges: number;
  readonly settled: number;
  readonly oneShotSettled: number;
  readonly aloneMs: number;
  readonly tokens: number;
  readonly costUsd: number;
}): { readonly total: number; readonly energy: number; readonly yield: number } {
  const aloneMinutes = Math.floor(input.aloneMs / MINUTE);
  const yieldXp = Math.round(
    input.landings * 12 +
      input.merges * 35 +
      input.settled * 18 +
      input.oneShotSettled * 25 +
      aloneMinutes * 1.5,
  );
  const energyRaw = Math.round(
    Math.sqrt(Math.max(0, input.tokens) / 100_000) * 14 + Math.max(0, input.costUsd) * 4,
  );
  const energyCap = Math.max(60, yieldXp);
  const energy = Math.min(energyRaw, energyCap);
  return { total: yieldXp + energy, energy, yield: yieldXp };
}

function tierProgress(
  value: number,
  tiers: ReadonlyArray<number>,
): {
  readonly index: number;
  readonly current: number | null;
  readonly next: number | null;
  readonly progress: number;
} {
  let index = -1;
  for (let i = 0; i < tiers.length; i += 1) {
    if (value >= tiers[i]!) index = i;
  }
  const current = index >= 0 ? tiers[index]! : null;
  const next = tiers[index + 1] ?? null;
  if (next === null) return { index, current, next: null, progress: 1 };
  const from = current ?? 0;
  const progress = Math.min(1, Math.max(0, (value - from) / Math.max(1, next - from)));
  return { index, current, next, progress };
}

function ladderOf(def: (typeof PILLAR_DEFS)[number], have: number): MasteryLadder {
  let earned = 0;
  let next: number | null = null;
  for (const rung of def.rungs) {
    if (have >= rung) earned += 1;
    else if (next === null) next = rung;
  }
  const reach = next === null ? 1 : Math.min(1, Math.max(0, have / next));
  return {
    id: def.id,
    pillar: def.pillar,
    unit: def.unit,
    have,
    rungs: def.rungs,
    earned,
    next,
    reach,
  };
}

function gradeOf(
  settled: number,
  oneShotRate: number | null,
  bullseyeRate: number | null,
): AutonomyGrade | null {
  if (settled < 3 || oneShotRate === null) return null;
  const score = bullseyeRate === null ? oneShotRate : oneShotRate * 0.7 + bullseyeRate * 0.3;
  if (score >= 0.78) return "S";
  if (score >= 0.58) return "A";
  return "B";
}

interface ColonyAcc {
  landings: number;
  merges: number;
  settled: number;
  oneShotSettled: number;
  aloneMs: number;
  tokens: number;
  costUsd: number;
  weekTokens: number;
  weekCostUsd: number;
  weekLandings: number;
  weekMerges: number;
  weekSettled: number;
  weekOneShot: number;
  weekAloneMs: number;
  todayTokens: number;
  models: Map<string, number>;
  lastAt: string | null;
  lastThreadId: string | null;
}

const emptyAcc = (): ColonyAcc => ({
  landings: 0,
  merges: 0,
  settled: 0,
  oneShotSettled: 0,
  aloneMs: 0,
  tokens: 0,
  costUsd: 0,
  weekTokens: 0,
  weekCostUsd: 0,
  weekLandings: 0,
  weekMerges: 0,
  weekSettled: 0,
  weekOneShot: 0,
  weekAloneMs: 0,
  todayTokens: 0,
  models: new Map(),
  lastAt: null,
  lastThreadId: null,
});

const later = (a: string | null, b: string) => (a === null || b > a ? b : a);

/**
 * Computes the complete four-horizon Progression snapshot from ledger facts and optional
 * read-only telemetry. Pure and deterministic for any `now`.
 */
export function progressionOf(
  facts: ReadonlyArray<Fact>,
  telemetry: ProgressionTelemetry | null,
  now: number,
  local: (ms: number) => Local = localOf,
): Progression {
  const week = weekStartOf(now);
  const todayDay = local(now).day;

  const threadDriver = new Map<string, string>();
  const threadModel = new Map<string, string>();
  const threadAsks = new Map<string, number>();
  const threadLandings = new Map<string, number>();
  const threadAloneMs = new Map<string, number>();
  const threadMerges = new Map<string, number>();
  const threadSettledAt = new Map<string, string>();

  const coloniesMap = new Map<string, ColonyAcc>();
  const colony = (driver: string): ColonyAcc => {
    let acc = coloniesMap.get(driver);
    if (acc === undefined) {
      acc = emptyAcc();
      coloniesMap.set(driver, acc);
    }
    return acc;
  };

  let bestSoloMs = 0;
  let totalMerges = 0;

  // First pass: capture drivers from `born` facts so landings/merges/settles attribute accurately.
  for (const fact of facts) {
    if (fact.kind === "born" && fact.data.driver !== null && fact.data.driver !== "") {
      threadDriver.set(fact.threadId, fact.data.driver);
    }
  }
  if (telemetry !== null) {
    for (const t of telemetry.threads) {
      if (t.driver !== null && t.driver !== "" && !threadDriver.has(t.threadId)) {
        threadDriver.set(t.threadId, t.driver);
      }
      if (t.model !== null && t.model !== "") {
        threadModel.set(t.threadId, t.model);
      }
    }
  }

  let latestGhost: { at: string; threadId: string; driver: string | null; aloneMs: number } | null =
    null;

  for (const fact of facts) {
    const ms = Date.parse(fact.at);
    const inWeek = !Number.isNaN(ms) && ms >= week.ms;
    const driver = threadDriver.get(fact.threadId) ?? null;

    if (fact.kind === "born" && driver !== null) {
      const acc = colony(driver);
      if (acc.lastAt === null || fact.at > acc.lastAt) {
        acc.lastAt = fact.at;
        acc.lastThreadId = fact.threadId;
      }
    } else if (fact.kind === "landed") {
      threadLandings.set(fact.threadId, (threadLandings.get(fact.threadId) ?? 0) + 1);
      threadAsks.set(fact.threadId, (threadAsks.get(fact.threadId) ?? 0) + fact.data.asks);
      threadAloneMs.set(fact.threadId, (threadAloneMs.get(fact.threadId) ?? 0) + fact.data.aloneMs);
      if (fact.data.closeOut === "done" && fact.data.asks === 0) {
        bestSoloMs = Math.max(bestSoloMs, fact.data.aloneMs);
      }
      if (driver !== null) {
        const acc = colony(driver);
        acc.landings += 1;
        acc.aloneMs += fact.data.aloneMs;
        if (inWeek) {
          acc.weekLandings += 1;
          acc.weekAloneMs += fact.data.aloneMs;
        }
        if (later(acc.lastAt, fact.at) === fact.at) {
          acc.lastAt = fact.at;
          acc.lastThreadId = fact.threadId;
        }
      }
    } else if (fact.kind === "merged") {
      totalMerges += 1;
      threadMerges.set(fact.threadId, (threadMerges.get(fact.threadId) ?? 0) + 1);
      if (driver !== null) {
        const acc = colony(driver);
        acc.merges += 1;
        if (inWeek) acc.weekMerges += 1;
        if (later(acc.lastAt, fact.at) === fact.at) {
          acc.lastAt = fact.at;
          acc.lastThreadId = fact.threadId;
        }
      }
    } else if (fact.kind === "settled") {
      const prev = threadSettledAt.get(fact.threadId);
      if (prev === undefined || fact.at > prev) threadSettledAt.set(fact.threadId, fact.at);
    }
  }

  // Fold thread-level autonomy & surface telemetry (fallback to pure ledger facts when telemetry is absent).
  let allSettled = 0;
  let allOneShot = 0;
  let allAskedSettled = 0;
  let allBullseye = 0;
  let allPocket = 0;
  let allRelay = 0;

  let weekSettled = 0;
  let weekOneShot = 0;
  let weekAskedSettled = 0;
  let weekBullseye = 0;
  let weekPocket = 0;
  let weekRelay = 0;

  let latestBullseye: { at: string; threadId: string; driver: string | null } | null = null;
  let latestPocket: { at: string; threadId: string; driver: string | null } | null = null;
  let latestRelay: { at: string; threadId: string; driver: string | null } | null = null;

  if (telemetry !== null && telemetry.threads.length > 0) {
    for (const t of telemetry.threads) {
      const settledAt = t.settledAt ?? threadSettledAt.get(t.threadId) ?? null;
      const settledMs = settledAt === null ? Number.NaN : Date.parse(settledAt);
      const inWeek = !Number.isNaN(settledMs) && settledMs >= week.ms;
      const driver = t.driver ?? threadDriver.get(t.threadId) ?? null;

      if (settledAt !== null) {
        allSettled += 1;
        if (inWeek) weekSettled += 1;
        if (t.oneShotSettled) {
          allOneShot += 1;
          if (inWeek) weekOneShot += 1;
          const alone = threadAloneMs.get(t.threadId) ?? 0;
          if (alone >= 10 * MINUTE && (latestGhost === null || settledAt > latestGhost.at)) {
            latestGhost = { at: settledAt, threadId: t.threadId, driver, aloneMs: alone };
          }
        }
        if (t.asks > 0) {
          allAskedSettled += 1;
          if (inWeek) weekAskedSettled += 1;
          if (t.settledAfterAnswer) {
            allBullseye += 1;
            if (inWeek) weekBullseye += 1;
            if (latestBullseye === null || settledAt > latestBullseye.at) {
              latestBullseye = { at: settledAt, threadId: t.threadId, driver };
            }
          }
        }
        if (t.pocketClosed) {
          allPocket += 1;
          if (inWeek) weekPocket += 1;
          if (latestPocket === null || settledAt > latestPocket.at) {
            latestPocket = { at: settledAt, threadId: t.threadId, driver };
          }
        }
        if (driver !== null) {
          const acc = colony(driver);
          acc.settled += 1;
          if (t.oneShotSettled) acc.oneShotSettled += 1;
          if (inWeek) {
            acc.weekSettled += 1;
            if (t.oneShotSettled) acc.weekOneShot += 1;
          }
        }
      }
      if (t.relayHandoff) {
        allRelay += 1;
        if (inWeek) weekRelay += 1;
        const relayAt = settledAt ?? new Date(now).toISOString();
        if (latestRelay === null || relayAt > latestRelay.at) {
          latestRelay = { at: relayAt, threadId: t.threadId, driver };
        }
      }
    }
  } else {
    for (const [threadId, settledAt] of threadSettledAt) {
      const settledMs = Date.parse(settledAt);
      const inWeek = !Number.isNaN(settledMs) && settledMs >= week.ms;
      const asks = threadAsks.get(threadId) ?? 0;
      const landings = threadLandings.get(threadId) ?? 0;
      const oneShot = landings > 0 && asks === 0;
      const driver = threadDriver.get(threadId) ?? null;

      allSettled += 1;
      if (inWeek) weekSettled += 1;
      if (oneShot) {
        allOneShot += 1;
        if (inWeek) weekOneShot += 1;
        const alone = threadAloneMs.get(threadId) ?? 0;
        if (alone >= 10 * MINUTE && (latestGhost === null || settledAt > latestGhost.at)) {
          latestGhost = { at: settledAt, threadId, driver, aloneMs: alone };
        }
      }
      if (driver !== null) {
        const acc = colony(driver);
        acc.settled += 1;
        if (oneShot) acc.oneShotSettled += 1;
        if (inWeek) {
          acc.weekSettled += 1;
          if (oneShot) acc.weekOneShot += 1;
        }
      }
    }
  }

  // Fold per-provider spend & token slices.
  let totalTokens = 0;
  let totalCostUsd = 0;
  let weekTokens = 0;
  let weekCostUsd = 0;

  if (telemetry !== null) {
    for (const slice of telemetry.spend) {
      if (slice.driver === "") continue;
      const acc = colony(slice.driver);
      if (slice.period === "all") {
        acc.tokens += slice.tokens;
        acc.costUsd += slice.costUsd;
        totalTokens += slice.tokens;
        totalCostUsd += slice.costUsd;
        if (slice.model !== null && slice.model !== "" && slice.tokens > 0) {
          acc.models.set(slice.model, (acc.models.get(slice.model) ?? 0) + slice.tokens);
        }
      } else if (slice.period === "week") {
        acc.weekTokens += slice.tokens;
        acc.weekCostUsd += slice.costUsd;
        weekTokens += slice.tokens;
        weekCostUsd += slice.costUsd;
      } else {
        acc.todayTokens += slice.tokens;
      }
    }
  }

  // Compute Colonies, weekly crown, and today's lead.
  const rawColonies = [...coloniesMap.entries()].map(([driver, acc]) => {
    const xp = colonyXpOf({
      landings: acc.landings,
      merges: acc.merges,
      settled: acc.settled,
      oneShotSettled: acc.oneShotSettled,
      aloneMs: acc.aloneMs,
      tokens: acc.tokens,
      costUsd: acc.costUsd,
    });
    const weekXp = colonyXpOf({
      landings: acc.weekLandings,
      merges: acc.weekMerges,
      settled: acc.weekSettled,
      oneShotSettled: acc.weekOneShot,
      aloneMs: acc.weekAloneMs,
      tokens: acc.weekTokens,
      costUsd: acc.weekCostUsd,
    }).total;
    const lvl = colonyLevelOf(xp.total);
    const modelEntries = [...acc.models.entries()].sort((a, b) => b[1] - a[1]);
    const modelSum = modelEntries.reduce((sum, [, tok]) => sum + tok, 0);
    const models: ColonyModel[] = modelEntries.slice(0, 3).map(([model, tokens]) => ({
      model,
      tokens,
      share: modelSum > 0 ? tokens / modelSum : 0,
    }));
    return {
      driver,
      ...lvl,
      xp: xp.total,
      energyXp: xp.energy,
      yieldXp: xp.yield,
      tokens: acc.tokens,
      costUsd: Math.round(acc.costUsd * 100) / 100,
      weekTokens: acc.weekTokens,
      weekCostUsd: Math.round(acc.weekCostUsd * 100) / 100,
      weekXp,
      todayTokens: acc.todayTokens,
      landings: acc.landings,
      merges: acc.merges,
      settled: acc.settled,
      oneShotSettled: acc.oneShotSettled,
      aloneMs: acc.aloneMs,
      topModel: models[0]?.model ?? null,
      models,
      lastAt: acc.lastAt,
      lastThreadId: acc.lastThreadId,
    };
  });

  let crownedDriver: string | null = null;
  let bestWeekXp = 0;
  let todayDriver: string | null = null;
  let bestTodayTokens = 0;
  for (const c of rawColonies) {
    if (c.weekXp > bestWeekXp) {
      bestWeekXp = c.weekXp;
      crownedDriver = c.driver;
    }
    if (c.todayTokens > bestTodayTokens) {
      bestTodayTokens = c.todayTokens;
      todayDriver = c.driver;
    }
  }

  const colonies: Colony[] = rawColonies
    .map((c) => ({
      ...c,
      crowned: c.driver === crownedDriver && bestWeekXp > 0,
      leadingToday: c.driver === todayDriver && bestTodayTokens > 0,
    }))
    .sort((a, b) => b.weekXp - a.weekXp || b.xp - a.xp || a.driver.localeCompare(b.driver));

  // Messages & limits
  const allMsg = telemetry?.messages.all ?? ZERO_SURFACES;
  const weekMsg = telemetry?.messages.week ?? ZERO_SURFACES;
  const totalMessages = allMsg.mac + allMsg.mobile + allMsg.other;
  const weekSurfaceKnown = weekMsg.mac + weekMsg.mobile;

  const limits = telemetry?.limits ?? {
    allHits: 0,
    weekHits: 0,
    lastHitAt: null,
    lastHitThreadId: null,
    lastHitDriver: null,
    allPhoenix: 0,
    weekPhoenix: 0,
    lastPhoenixAt: null,
    lastPhoenixThreadId: null,
    lastPhoenixDriver: null,
  };

  const burn = tierProgress(weekCostUsd, WEEKLY_BURN_USD);
  const tokTier = tierProgress(weekTokens, WEEKLY_TOKENS);
  const weekOneShotRate = weekSettled > 0 ? weekOneShot / weekSettled : null;
  const weekBullseyeRate = weekAskedSettled > 0 ? weekBullseye / weekAskedSettled : null;

  const weekly: WeeklyCycle = {
    weekStart: week.iso,
    costUsd: Math.round(weekCostUsd * 100) / 100,
    tokens: weekTokens,
    burnTierIndex: burn.index,
    currentBurnUsd: burn.current,
    nextBurnUsd: burn.next,
    burnProgress: burn.progress,
    tokenTierIndex: tokTier.index,
    currentTokens: tokTier.current,
    nextTokens: tokTier.next,
    tokenProgress: tokTier.progress,
    settled: weekSettled,
    oneShotSettled: weekOneShot,
    oneShotRate: weekOneShotRate,
    askedSettled: weekAskedSettled,
    bullseyeAnswers: weekBullseye,
    bullseyeRate: weekBullseyeRate,
    autonomyGrade: gradeOf(weekSettled, weekOneShotRate, weekBullseyeRate),
    messages: weekMsg,
    macShare: weekSurfaceKnown > 0 ? weekMsg.mac / weekSurfaceKnown : null,
    mobileShare: weekSurfaceKnown > 0 ? weekMsg.mobile / weekSurfaceKnown : null,
    pocketCloses: weekPocket,
    relayHandoffs: weekRelay,
    limitHits: limits.weekHits,
    phoenixLandings: limits.weekPhoenix,
    crownedDriver,
  };

  const autonomy: AutonomyOverview = {
    settled: allSettled,
    oneShotSettled: allOneShot,
    oneShotRate: allSettled > 0 ? allOneShot / allSettled : null,
    askedSettled: allAskedSettled,
    bullseyeAnswers: allBullseye,
    bullseyeRate: allAskedSettled > 0 ? allBullseye / allAskedSettled : null,
    messages: allMsg,
    totalMessages,
    tokensPerMessage:
      totalMessages > 0 && totalTokens > 0 ? Math.round(totalTokens / totalMessages) : null,
    messagesPerSettled:
      allSettled > 0 && totalMessages > 0
        ? Math.round((totalMessages / allSettled) * 10) / 10
        : null,
    pocketCloses: allPocket,
    relayHandoffs: allRelay,
    limitHits: limits.allHits,
    phoenixLandings: limits.allPhoenix,
    totalCostUsd: Math.round(totalCostUsd * 100) / 100,
    totalTokens,
  };

  const disk = telemetry?.disk ?? { movedBytes: 0, movedFolders: 0 };
  const care: HangarCare = {
    movedBytes: disk.movedBytes,
    movedFolders: disk.movedFolders,
    springClean: disk.movedBytes >= 10 * GIB,
    externalDock: disk.movedFolders >= 1,
  };

  // Mastery Pillars
  const valuesById: Readonly<Record<string, number>> = {
    "one-shot": allOneShot,
    bullseye: allBullseye,
    "solo-flight": Math.floor(bestSoloMs / MINUTE),
    merges: totalMerges,
    "pocket-close": allPocket,
    "relay-handoff": allRelay,
    "lifetime-usd": Math.floor(totalCostUsd),
    "lifetime-tokens": totalTokens,
    redlines: limits.allHits,
    phoenix: limits.allPhoenix,
  };

  const allLadders = PILLAR_DEFS.map((def) => ladderOf(def, valuesById[def.id] ?? 0));
  const pillarIds: ReadonlyArray<PillarId> = ["autonomy", "command", "reactor"];
  const pillars: MasteryPillar[] = pillarIds.map((id) => {
    const ladders = allLadders.filter((l) => l.pillar === id);
    return {
      id,
      earned: ladders.reduce((s, l) => s + l.earned, 0),
      of: ladders.reduce((s, l) => s + l.rungs.length, 0),
      ladders,
    };
  });

  // Goal-Gradient "In Reach": gather candidate goals across all horizons and surface the 3 closest.
  const candidates: GoalInReach[] = [];
  if (weekly.nextBurnUsd !== null && weekly.costUsd > 0) {
    candidates.push({
      id: `week-burn:${weekly.nextBurnUsd}`,
      horizon: "weekly",
      driver: weekly.crownedDriver,
      have: Math.round(weekly.costUsd),
      of: weekly.nextBurnUsd,
      unit: "usd",
      progress: weekly.costUsd / weekly.nextBurnUsd,
      code: "weekly-burn",
      param: weekly.nextBurnUsd,
    });
  }
  if (weekly.nextTokens !== null && weekly.tokens > 0) {
    candidates.push({
      id: `week-tokens:${weekly.nextTokens}`,
      horizon: "weekly",
      driver: weekly.crownedDriver,
      have: weekly.tokens,
      of: weekly.nextTokens,
      unit: "tokens",
      progress: weekly.tokens / weekly.nextTokens,
      code: "weekly-tokens",
      param: weekly.nextTokens,
    });
  }
  for (const c of colonies) {
    if (c.xp <= 0) continue;
    candidates.push({
      id: `colony:${c.driver}:lv${c.level + 1}`,
      horizon: "colony",
      driver: c.driver,
      have: c.intoLevel,
      of: c.levelSpan,
      unit: "xp",
      progress: c.progress,
      code: "colony-next",
      param: c.level + 1,
    });
  }
  for (const l of allLadders) {
    if (l.next === null || l.have <= 0) continue;
    candidates.push({
      id: `mastery:${l.id}:${l.next}`,
      horizon: "mastery",
      driver: null,
      have: l.have,
      of: l.next,
      unit: l.unit,
      progress: l.reach,
      code: l.id,
      param: l.next,
    });
  }

  candidates.sort((a, b) => b.progress - a.progress);
  // Prefer diversity across horizons (at most 2 from any single horizon) while honoring closest-first.
  const inReach: GoalInReach[] = [];
  const horizonCount: Record<GoalHorizon, number> = { weekly: 0, colony: 0, mastery: 0 };
  for (const cand of candidates) {
    if (inReach.length >= 3) break;
    if (horizonCount[cand.horizon] >= 2) continue;
    inReach.push(cand);
    horizonCount[cand.horizon] += 1;
  }

  // Unified 3-tier Notification Notice stream (deterministic IDs so `seen` deduplicates cleanly).
  const notices: ProgressionNotice[] = [];
  const nowIso = new Date(now).toISOString();

  for (const c of colonies) {
    if (c.level >= 2 && c.lastAt !== null) {
      notices.push({
        id: `colony:${c.driver}:lv${c.level}`,
        tier: "base",
        kind: "colony-level",
        at: c.lastAt,
        threadId: c.lastThreadId,
        driver: c.driver,
        value: c.level,
        secondary: c.stage,
      });
    }
    if (c.crowned && colonies.length > 1 && c.weekXp >= 60) {
      notices.push({
        id: `bloom:${week.iso}:${c.driver}`,
        tier: "base",
        kind: "bloom-crown",
        at: c.lastAt ?? nowIso,
        threadId: c.lastThreadId,
        driver: c.driver,
        value: c.level,
        secondary: c.weekTokens,
      });
    }
  }

  if (weekly.currentBurnUsd !== null) {
    const crown = colonies.find((c) => c.crowned) ?? colonies[0];
    notices.push({
      id: `week-burn:${week.iso}:${weekly.currentBurnUsd}`,
      tier: "milestone",
      kind: "weekly-burn",
      at: crown?.lastAt ?? nowIso,
      threadId: crown?.lastThreadId ?? null,
      driver: crown?.driver ?? null,
      value: weekly.currentBurnUsd,
      secondary: Math.round(weekly.costUsd),
    });
  }

  if (weekly.currentTokens !== null) {
    const crown = colonies.find((c) => c.crowned) ?? colonies[0];
    notices.push({
      id: `week-tokens:${week.iso}:${weekly.currentTokens}`,
      tier: "milestone",
      kind: "weekly-tokens",
      at: crown?.lastAt ?? nowIso,
      threadId: crown?.lastThreadId ?? null,
      driver: crown?.driver ?? null,
      value: weekly.currentTokens,
      secondary: null,
    });
  }

  if (limits.lastPhoenixAt !== null && limits.allPhoenix > 0) {
    notices.push({
      id: `phoenix:${limits.lastPhoenixThreadId ?? todayDay}:${limits.allPhoenix}`,
      tier: "milestone",
      kind: "phoenix",
      at: limits.lastPhoenixAt,
      threadId: limits.lastPhoenixThreadId,
      driver: limits.lastPhoenixDriver,
      value: limits.allPhoenix,
      secondary: null,
    });
  }

  if (limits.lastHitAt !== null && limits.allHits > 0) {
    notices.push({
      id: `redline:${limits.lastHitThreadId ?? todayDay}:${limits.allHits}`,
      tier: "moment",
      kind: "redline",
      at: limits.lastHitAt,
      threadId: limits.lastHitThreadId,
      driver: limits.lastHitDriver,
      value: limits.allHits,
      secondary: null,
    });
  }

  if (latestGhost !== null) {
    notices.push({
      id: `ghost:${latestGhost.threadId}`,
      tier: "moment",
      kind: "ghost-flight",
      at: latestGhost.at,
      threadId: latestGhost.threadId,
      driver: latestGhost.driver,
      value: Math.floor(latestGhost.aloneMs / MINUTE),
      secondary: null,
    });
  }

  if (latestBullseye !== null) {
    notices.push({
      id: `bullseye:${latestBullseye.threadId}`,
      tier: "moment",
      kind: "bullseye",
      at: latestBullseye.at,
      threadId: latestBullseye.threadId,
      driver: latestBullseye.driver,
      value: allBullseye,
      secondary: null,
    });
  }

  if (latestPocket !== null) {
    notices.push({
      id: `pocket:${latestPocket.threadId}`,
      tier: "moment",
      kind: "pocket-close",
      at: latestPocket.at,
      threadId: latestPocket.threadId,
      driver: latestPocket.driver,
      value: allPocket,
      secondary: null,
    });
  }

  if (latestRelay !== null) {
    notices.push({
      id: `relay:${latestRelay.threadId}`,
      tier: "moment",
      kind: "relay-handoff",
      at: latestRelay.at,
      threadId: latestRelay.threadId,
      driver: latestRelay.driver,
      value: allRelay,
      secondary: null,
    });
  }

  const tierOrder: Readonly<Record<NoticeTier, number>> = { base: 0, milestone: 1, moment: 2 };
  notices.sort(
    (a, b) => tierOrder[a.tier] - tierOrder[b.tier] || (b.at > a.at ? 1 : b.at < a.at ? -1 : 0),
  );

  // Per-model strain efficiency & autonomy profiles (e.g., Neon vs. Opus visual deltas).
  interface ModelAcc {
    driver: string;
    tokens: number;
    costUsd: number;
    weekTokens: number;
    weekCostUsd: number;
    cells: number;
    settled: number;
    oneShotSettled: number;
    askedSettled: number;
    bullseyeAnswers: number;
    totalAloneMs: number;
    totalAsks: number;
    merges: number;
  }
  const modelMap = new Map<string, ModelAcc>();
  const modelAcc = (model: string, driver: string): ModelAcc => {
    let acc = modelMap.get(model);
    if (acc === undefined) {
      acc = {
        driver,
        tokens: 0,
        costUsd: 0,
        weekTokens: 0,
        weekCostUsd: 0,
        cells: 0,
        settled: 0,
        oneShotSettled: 0,
        askedSettled: 0,
        bullseyeAnswers: 0,
        totalAloneMs: 0,
        totalAsks: 0,
        merges: 0,
      };
      modelMap.set(model, acc);
    }
    return acc;
  };

  if (telemetry !== null) {
    for (const slice of telemetry.spend) {
      if (slice.model === null || slice.model === "" || slice.driver === "") continue;
      const acc = modelAcc(slice.model, slice.driver);
      if (slice.period === "all") {
        acc.tokens += slice.tokens;
        acc.costUsd += slice.costUsd;
      } else if (slice.period === "week") {
        acc.weekTokens += slice.tokens;
        acc.weekCostUsd += slice.costUsd;
      }
    }
    for (const t of telemetry.threads) {
      const model = t.model ?? threadModel.get(t.threadId) ?? null;
      const driver = t.driver ?? threadDriver.get(t.threadId) ?? null;
      if (model === null || model === "" || driver === null || driver === "") continue;
      const acc = modelAcc(model, driver);
      acc.cells += 1;
      acc.merges += threadMerges.get(t.threadId) ?? 0;
      const settledAt = t.settledAt ?? threadSettledAt.get(t.threadId) ?? null;
      if (settledAt !== null) {
        acc.settled += 1;
        acc.totalAsks += t.asks;
        acc.totalAloneMs += threadAloneMs.get(t.threadId) ?? 0;
        if (t.oneShotSettled) acc.oneShotSettled += 1;
        if (t.asks > 0) {
          acc.askedSettled += 1;
          if (t.settledAfterAnswer) acc.bullseyeAnswers += 1;
        }
      }
    }
  }

  const models: ModelProfile[] = [...modelMap.entries()]
    .map(([model, acc]): ModelProfile => {
      const oneShotRate = acc.settled > 0 ? acc.oneShotSettled / acc.settled : null;
      const bullseyeRate = acc.askedSettled > 0 ? acc.bullseyeAnswers / acc.askedSettled : null;
      const avgAloneMin =
        acc.settled > 0 ? Math.round((acc.totalAloneMs / MINUTE / acc.settled) * 10) / 10 : null;
      const avgAsks = acc.settled > 0 ? Math.round((acc.totalAsks / acc.settled) * 10) / 10 : null;
      const costPerSettledUsd =
        acc.settled > 0 && acc.costUsd > 0
          ? Math.round((acc.costUsd / acc.settled) * 100) / 100
          : null;
      const soloFactor = avgAloneMin === null ? 0 : Math.min(1, avgAloneMin / 25);
      const autonomyScore = Math.round(
        ((oneShotRate ?? 0) * 0.55 + (bullseyeRate ?? oneShotRate ?? 0) * 0.25 + soloFactor * 0.2) *
          100,
      );
      return {
        model,
        driver: acc.driver,
        tokens: acc.tokens,
        costUsd: Math.round(acc.costUsd * 100) / 100,
        weekTokens: acc.weekTokens,
        weekCostUsd: Math.round(acc.weekCostUsd * 100) / 100,
        cells: acc.cells,
        settled: acc.settled,
        oneShotSettled: acc.oneShotSettled,
        oneShotRate,
        askedSettled: acc.askedSettled,
        bullseyeAnswers: acc.bullseyeAnswers,
        bullseyeRate,
        avgAloneMin,
        avgAsks,
        merges: acc.merges,
        costPerSettledUsd,
        autonomyScore,
      };
    })
    .filter((m) => m.tokens > 0 || m.cells > 0)
    .sort((a, b) => b.weekTokens - a.weekTokens || b.tokens - a.tokens || b.cells - a.cells)
    .slice(0, 8);

  return {
    colonies,
    models,
    weekly,
    autonomy,
    care,
    inReach,
    pillars,
    notices,
  };
}
