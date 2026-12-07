// A feat's rarity and each provider Colony's authentic brand tint, matching
// `apps/web/src/stemcells/tokens/stemcells.css` so Colonies, Delta bars and Liquid Glass
// notices speak one colour language across Mac and phone.

import type { NoticeTier, Rarity } from "./kit";

export interface Hue {
  /** The rarity's word. */
  readonly ink: string;
  /** An earned rung's dot. */
  readonly fill: string;
}

export const HUES: Readonly<Record<Rarity, Hue>> = {
  common: {
    ink: "text-foreground-muted",
    fill: "bg-foreground-muted",
  },
  rare: {
    ink: "text-rarity-rare",
    fill: "bg-rarity-rare",
  },
  legendary: {
    ink: "text-rarity-legendary",
    fill: "bg-rarity-legendary",
  },
  secret: {
    ink: "text-rarity-secret",
    fill: "bg-rarity-secret",
  },
};

/** Provider hex tints matching `--sc-provider-*` in `stemcells.css`. */
export const PROVIDER_TINT: Readonly<Record<string, string>> = {
  antigravity: "#a879e8",
  claudeAgent: "#d97757",
  codex: "#10a37f",
  cursor: "#22b8cf",
  grok: "#e0479e",
  opencode: "#84cc16",
  kiro: "#9046ff",
  muse: "#0081fb",
  pi: "#f0567a",
  fx: "#e879f9",
};

const TIER_TINT: Readonly<Record<NoticeTier, string>> = {
  moment: "#2ad394",
  milestone: "#51a2ff",
  base: "#a879e8",
};

/** Hex accent for a Colony or celebration notice. */
export function providerTintOf(driver: string | null, tier: NoticeTier = "base"): string {
  if (driver !== null && PROVIDER_TINT[driver] !== undefined) return PROVIDER_TINT[driver]!;
  return TIER_TINT[tier];
}

/** Hex with an alpha suffix (`0..1`): "#a879e833". */
export function withAlpha(hex: string, alpha: number): string {
  const byte = Math.max(0, Math.min(255, Math.round(alpha * 255)))
    .toString(16)
    .padStart(2, "0");
  return `${hex}${byte}`;
}

/** A feat new since it was last shown: the phone's token for the Mac's success. */
export const NEW_DOT = "bg-stage-done";

/** A count's bar, in the words' own ink: its track, and what fills it. */
export const BAR = { track: "bg-foreground/12", fill: "bg-foreground" } as const;
