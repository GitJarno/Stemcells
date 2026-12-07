/**
 * Words and Hermes-safe formatters for Living Colonies, Weekly Cycles, Autonomy lenses,
 * Goal-Gradient cards, and 3-tier Celebration Notices. Shared identically across Mac and phone.
 */
import type {
  Colony,
  GoalInReach,
  MasteryLadder,
  PillarId,
  ProgressionNotice,
} from "../ledger/progression.ts";
import { countWords } from "./feats.ts";

/** Morphogenetic stages 1..10 (index 0..9). Past 10 becomes Apex II, Apex III, … */
export const STAGE_NAMES: ReadonlyArray<string> = [
  "Spore",
  "Sprout",
  "Cluster",
  "Nest",
  "Grove",
  "Reef",
  "Spire",
  "Atrium",
  "Sanctuary",
  "Apex",
];

const ROMAN = ["", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];

/** Stage title for any 1-based Colony level: "Spire", "Apex", "Apex II". */
export function stageNameOf(level: number): string {
  if (level <= STAGE_NAMES.length) return STAGE_NAMES[Math.max(0, level - 1)]!;
  const extra = level - STAGE_NAMES.length;
  return extra < ROMAN.length ? `Apex ${ROMAN[extra]}` : `Apex ${extra + 1}`;
}

export interface ColonyIdentity {
  readonly label: string;
  readonly habitat: string;
  readonly form: "prism" | "coral" | "circuit" | "tidepool" | "bloom" | "lattice";
}

const COLONIES: Readonly<Record<string, ColonyIdentity>> = {
  antigravity: { label: "Antigravity", habitat: "Prism Lattice", form: "prism" },
  claudeAgent: { label: "Claude", habitat: "Ember Coral", form: "coral" },
  codex: { label: "Codex", habitat: "Verdant Circuit", form: "circuit" },
  cursor: { label: "Cursor", habitat: "Cyan Tidepool", form: "tidepool" },
  grok: { label: "Grok", habitat: "Plasma Bloom", form: "bloom" },
  opencode: { label: "OpenCode", habitat: "Moss Matrix", form: "circuit" },
  kiro: { label: "Kiro", habitat: "Violet Spire", form: "prism" },
  muse: { label: "Muse", habitat: "Cobalt Reef", form: "tidepool" },
  pi: { label: "Pi", habitat: "Rose Coral", form: "coral" },
  fx: { label: "FX", habitat: "Neon Bloom", form: "bloom" },
};

/** Provider display label and habitat form, falling back cleanly for any custom driver. */
export function colonyIdentityOf(driver: string | null): ColonyIdentity {
  if (driver === null || driver === "") {
    return { label: "Crew", habitat: "Home Colony", form: "lattice" };
  }
  const known = COLONIES[driver];
  if (known !== undefined) return known;
  const clean = driver.replace(/Agent$/, "");
  const label = clean.charAt(0).toUpperCase() + clean.slice(1);
  return { label, habitat: "Living Colony", form: "lattice" };
}

/** Human-readable short model strain name: "gemini-4-neon" -> "Neon", "claude-opus-4-6" -> "Opus 4.6". */
export function strainLabel(model: string | null): string | null {
  if (model === null || model === "") return null;
  const lower = model.toLowerCase();
  if (lower.includes("neon")) return "Neon";
  const claude = /claude[-_ ]?(opus|sonnet|haiku)(?:[-_ ]?(\d+)(?:[-._ ](\d+))?)?/i.exec(model);
  if (claude !== null) {
    const family = claude[1]!.charAt(0).toUpperCase() + claude[1]!.slice(1).toLowerCase();
    const ver =
      claude[2] !== undefined
        ? claude[3] !== undefined
          ? ` ${claude[2]}.${claude[3]}`
          : ` ${claude[2]}`
        : "";
    return `${family}${ver}`;
  }
  const gpt = /(gpt[-_ ]?\d+(?:\.\d+)?(?:[-_ ]?codex)?)/i.exec(model);
  if (gpt !== null) return gpt[1]!.replaceAll("_", "-").toUpperCase().replace("CODEX", "Codex");
  const stripped = model.replace(/^models\//, "");
  return stripped.length > 22 ? `${stripped.slice(0, 21)}…` : stripped;
}

/** Compact Hermes-safe USD: "$14", "$284", "$1.4k". */
export function usdWords(usd: number): string {
  if (usd >= 10_000) return `$${Math.round(usd / 100) / 10}k`;
  if (usd >= 1_000) return `$${Math.round(usd / 100) / 10}k`;
  if (usd >= 10) return `$${Math.round(usd)}`;
  return `$${Math.round(usd * 10) / 10}`;
}

/** Compact Hermes-safe token count: "420k", "14.2M", "1.8B". */
export function tokenWords(tokens: number): string {
  if (tokens >= 1_000_000_000) return `${Math.round(tokens / 100_000_000) / 10}B`;
  if (tokens >= 1_000_000) {
    const m = tokens / 1_000_000;
    return m >= 100 ? `${Math.round(m)}M` : `${Math.round(m * 10) / 10}M`;
  }
  if (tokens >= 1_000) return `${Math.round(tokens / 1_000)}k`;
  return String(Math.floor(tokens));
}

/** Compact Hermes-safe byte formatter: "12.4 GB", "640 MB". */
export function bytesWords(bytes: number): string {
  const gib = 1024 * 1024 * 1024;
  const mib = 1024 * 1024;
  if (bytes >= gib) return `${Math.round((bytes / gib) * 10) / 10} GB`;
  if (bytes >= mib) return `${Math.round(bytes / mib)} MB`;
  return `${Math.round(bytes / 1024)} KB`;
}

export function pctWords(rate: number | null): string {
  if (rate === null) return "-";
  return `${Math.round(Math.min(1, Math.max(0, rate)) * 100)}%`;
}

export const PILLAR_NAMES: Readonly<Record<PillarId, string>> = {
  autonomy: "Autonomy",
  command: "Command",
  reactor: "Energy",
};

export const PILLAR_ABOUT: Readonly<Record<PillarId, string>> = {
  autonomy: "How far your Cells go without asking.",
  command: "Shipping across Mac and phone.",
  reactor: "Compute harnessed and limits weathered.",
};

const MASTERY_NAMES: Readonly<Record<string, string>> = {
  "one-shot": "Zero-ask settles",
  bullseye: "One-shot answers",
  "solo-flight": "Longest solo flight",
  merges: "Pull requests merged",
  "pocket-close": "Pocket closes",
  "relay-handoff": "Mac ↔ phone relays",
  "lifetime-usd": "API value harnessed",
  "lifetime-tokens": "Tokens burned",
  redlines: "Overdrives hit",
  phoenix: "Second winds",
};

export const masteryName = (id: string): string => MASTERY_NAMES[id] ?? id;

export function formatMasteryValue(value: number, unit: MasteryLadder["unit"] | "xp"): string {
  switch (unit) {
    case "usd":
      return usdWords(value);
    case "tokens":
      return tokenWords(value);
    case "minutes":
      return value >= 60
        ? value % 60 === 0
          ? `${Math.floor(value / 60)} h`
          : `${Math.floor(value / 60)} h ${value % 60} m`
        : `${value} m`;
    case "xp":
      return `${countWords(value)} XP`;
    default:
      return countWords(value);
  }
}

export function goalTitle(goal: GoalInReach): string {
  switch (goal.code) {
    case "weekly-burn":
      return `${usdWords(Number(goal.param ?? goal.of))} weekly energy`;
    case "weekly-tokens":
      return `${tokenWords(Number(goal.param ?? goal.of))} weekly tokens`;
    case "colony-next": {
      const id = colonyIdentityOf(goal.driver);
      const lvl = Number(goal.param ?? 2);
      return `${id.label} · Lv. ${lvl} ${stageNameOf(lvl)}`;
    }
    default:
      return `${masteryName(goal.code)} · ${formatMasteryValue(goal.of, goal.unit)}`;
  }
}

export function goalProgressLine(goal: GoalInReach): string {
  return `${formatMasteryValue(goal.have, goal.unit)} of ${formatMasteryValue(goal.of, goal.unit)}`;
}

/** Copy for a unified Duo / Mac Liquid Glass notice pill. Two crisp lines + chip. */
export function noticeCopy(
  notice: ProgressionNotice,
  cellName: string | null,
): {
  readonly eyebrow: string;
  readonly title: string;
  readonly story: string;
  readonly chip: string;
} {
  const who = cellName === null ? "" : `${cellName} · `;
  const id = colonyIdentityOf(notice.driver);
  switch (notice.kind) {
    case "colony-level":
      return {
        eyebrow: `${id.label} Colony · Lv. ${notice.value}`,
        title: `${stageNameOf(notice.value)} reached`,
        story: `${who}${id.habitat} evolved`,
        chip: `Lv. ${notice.value}`,
      };
    case "bloom-crown":
      return {
        eyebrow: "Weekly Bloom · New lead",
        title: `${id.label} took the week`,
        story: `${who}${id.habitat} leads this cycle`,
        chip: `Lv. ${notice.value}`,
      };
    case "weekly-burn":
      return {
        eyebrow: "Weekly Energy",
        title: `${usdWords(notice.value)} harnessed`,
        story: `${who}API value this week`,
        chip: usdWords(notice.value),
      };
    case "weekly-tokens":
      return {
        eyebrow: "Weekly Burn",
        title: `${tokenWords(notice.value)} tokens`,
        story: `${who}Flowing through your crew`,
        chip: tokenWords(notice.value),
      };
    case "phoenix":
      return {
        eyebrow: "Second Wind",
        title: "Finished past the limit",
        story: `${who}Auto-resumed and landed Done`,
        chip: `#${notice.value}`,
      };
    case "redline":
      return {
        eyebrow: "Overdrive",
        title: "Pushed to the limit",
        story: `${who}${id.label} hit 100% capacity`,
        chip: `#${notice.value}`,
      };
    case "ghost-flight":
      return {
        eyebrow: "Zero-Ask Flight",
        title: "Settled without a word",
        story: `${who}${notice.value} min solo · 0 asks`,
        chip: "+XP",
      };
    case "bullseye":
      return {
        eyebrow: "One-Shot Answer",
        title: "Straight to settled",
        story: `${who}One answer closed the run`,
        chip: "+XP",
      };
    case "pocket-close":
      return {
        eyebrow: "Pocket Command",
        title: "Closed from mobile",
        story: `${who}Steered and settled on the go`,
        chip: "+XP",
      };
    case "relay-handoff":
      return {
        eyebrow: "Cross-Surface Relay",
        title: "Mac ↔ phone handoff",
        story: `${who}Flowed across both devices`,
        chip: "+XP",
      };
  }
}

export function colonyLevelLine(colony: Colony): string {
  return `Lv. ${colony.level} · ${stageNameOf(colony.level)}`;
}

export const PROGRESSION = {
  coloniesTitle: "Colonies",
  coloniesAbout: "Each provider grows its own living habitat from real work.",
  coloniesEmpty: "Launch a Cell to seed your first Colony.",
  weeklyCrown: "Weekly Bloom",
  todayLead: "Leading today",
  weeklyTitle: "This week's cycle",
  weeklyAbout: "Resets every Monday, never punishes a break.",
  inReachTitle: "In reach",
  inReachEmpty: "Your closest milestones will appear here as your crew flies.",
  autonomyTitle: "Autonomy & command",
  oneShotLabel: "Zero-ask settles",
  bullseyeLabel: "Answer → settle",
  surfaceSplitLabel: "Mac vs. phone",
  leverageLabel: "Leverage",
  overdriveLabel: "Overdrives · Second winds",
  careTitle: "Hangar care",
  careAbout: "Quiet maintenance, never a chore ladder.",
  springClean: "Spring clean",
  externalDock: "External dock",
  energyLabel: "Energy",
  yieldLabel: "Yield",
  autonomyLabel: "Autonomy",
  strainLabel: "Strain",
  whileAwayEyebrow: "While you were away",
  whileAwayTitle: (count: number) => `${count} milestones landed`,
  whileAwayStory: (topTitle: string) => `${topTitle} and more in Collection`,
  pinToColony: (label: string) => `Pin to ${label}`,
} as const;
