// Layout geometry, view-mode parsing, and live project pulse aggregation for the mobile project
// picker (`ProjectGrid.tsx`, `ProjectViewToggle.tsx`). Pure so unit tests need no native mocks.

import { type ProjectCell, projectSignal } from "../../../../../stemcells/projects/signal.ts";
import { activeCount } from "../../../../../stemcells/words/awake.ts";

export type ProjectPickerViewMode = "grid" | "list";

/** Highest-priority live state among a project's awake Cells, for the tile's status dot. */
export type ProjectPulseMood = "needs-you" | "working" | "awake";

export interface ProjectPulseCell extends ProjectCell {
  readonly mood: ProjectPulseMood | null;
}

export interface ProjectPulse {
  readonly awake: number;
  readonly activeLabel: string | null;
  readonly age: string | null;
  readonly mood: ProjectPulseMood | null;
  readonly signal: string | null;
}

const MOOD_PRIORITY: Readonly<Record<ProjectPulseMood, number>> = {
  awake: 1,
  working: 2,
  "needs-you": 3,
};

/** Stored mode string to our mode; anything missing or unrecognised defaults to `"grid"`. */
export function parsePickerViewMode(raw: string | null): ProjectPickerViewMode {
  if (raw === null) return "grid";
  const trimmed = raw.trim();
  if (trimmed === "list") return "list";
  try {
    const parsed: unknown = JSON.parse(trimmed);
    return parsed === "list" ? "list" : "grid";
  } catch {
    return "grid";
  }
}

/** Responsive column count for the grid container's inner width in points (3 columns on phones & Duo). */
export function projectGridColumns(width: number): number {
  if (width < 320) return 2;
  if (width < 680) return 3;
  if (width < 940) return 4;
  return 5;
}

export interface ProjectGridMetrics {
  readonly columns: number;
  readonly gap: number;
  readonly cardWidth: number;
  readonly iconSize: number;
  readonly bannerHeight: number;
  readonly compact: boolean;
}

/** Exact column count, card width, and tile proportions for a container `width` in points. */
export function projectGridMetrics(width: number, gap?: number): ProjectGridMetrics {
  const safeWidth = Math.max(0, width);
  const columns = projectGridColumns(safeWidth);
  const resolvedGap = gap ?? (safeWidth < 460 ? 10 : 12);
  const cardWidth =
    safeWidth > 0 ? Math.floor((safeWidth - resolvedGap * (columns - 1)) / columns) : 0;
  const compact = cardWidth > 0 && cardWidth < 136;
  const iconSize = compact ? 38 : cardWidth >= 176 ? 48 : 44;
  const bannerHeight = compact ? 44 : cardWidth >= 176 ? 58 : 52;
  return { columns, gap: resolvedGap, cardWidth, iconSize, bannerHeight, compact };
}

/** Summarises a project's Cells into the grid tile's active count, recency, and top live mood. */
export function projectPulseFromCells(
  cells: ReadonlyArray<ProjectPulseCell>,
  age: (atMs: number) => string,
): ProjectPulse {
  let awake = 0;
  let usedAt: number | null = null;
  let mood: ProjectPulseMood | null = null;
  for (const cell of cells) {
    if (cell.awake) {
      awake += 1;
      const cellMood = cell.mood ?? "awake";
      if (mood === null || MOOD_PRIORITY[cellMood] > MOOD_PRIORITY[mood]) {
        mood = cellMood;
      }
    }
    if (cell.usedAt !== null && (usedAt === null || cell.usedAt > usedAt)) {
      usedAt = cell.usedAt;
    }
  }
  return {
    awake,
    activeLabel: awake > 0 ? activeCount(awake) : null,
    age: usedAt === null ? null : age(usedAt),
    mood,
    signal: projectSignal(cells, age),
  };
}
