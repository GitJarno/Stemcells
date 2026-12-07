// Deterministic banner palette and generative motif specs for the mobile project picker grid.
// Every project gets its own recognizable colored banner and subtle geometric motif from its mark
// and title, with zero external assets and zero runtime randomness.

import {
  MADE_FILL,
  OWN_INK,
  type ProjectMarkLook,
} from "../../../../../stemcells/brand/projectMark.ts";

export type BannerMotif =
  | "contours"
  | "constellation"
  | "horizon"
  | "lattice"
  | "ripples"
  | "prism";

export const BANNER_MOTIFS: ReadonlyArray<BannerMotif> = [
  "contours",
  "constellation",
  "horizon",
  "lattice",
  "ripples",
  "prism",
];

const BANNER_HUES: ReadonlyArray<string> = [
  MADE_FILL.indigo!,
  MADE_FILL.amber!,
  MADE_FILL.rose!,
  MADE_FILL.emerald!,
  MADE_FILL.sky!,
  MADE_FILL.orange!,
  MADE_FILL.teal!,
  MADE_FILL.violet!,
  MADE_FILL.blue!,
  MADE_FILL.pink!,
  MADE_FILL.cyan!,
  MADE_FILL.purple!,
];

/** Fast deterministic 32-bit FNV-1a hash for project titles and keys. */
export function hashProjectSeed(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export interface ProjectBannerSpec {
  readonly baseColor: string;
  readonly inkColor: string;
  readonly motif: BannerMotif;
  /** Normalized 0..1 variation so projects sharing a motif still vary subtly. */
  readonly variant: number;
  readonly isOwn: boolean;
}

/** Resolves a project's deterministic banner color, motif, and subtle variation. */
export function projectBannerOf(input: {
  readonly title: string;
  readonly look: ProjectMarkLook;
}): ProjectBannerSpec {
  const seed = hashProjectSeed(input.title.trim().toLowerCase() || "project");
  const motif = BANNER_MOTIFS[seed % BANNER_MOTIFS.length]!;
  const variant = ((seed >>> 8) & 0xff) / 255;

  if (input.look.kind === "own") {
    return {
      baseColor: "#22242A",
      inkColor: OWN_INK,
      motif,
      variant,
      isOwn: true,
    };
  }

  const baseColor =
    input.look.kind === "made" ? input.look.fill : BANNER_HUES[(seed >>> 16) % BANNER_HUES.length]!;

  return {
    baseColor,
    inkColor: "#FFFFFF",
    motif,
    variant,
    isOwn: false,
  };
}
