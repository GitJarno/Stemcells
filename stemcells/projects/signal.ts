/**
 * What a project's row says where a new Cell's project is chosen, in place of its folder's path:
 * how many of its Cells are active and when it was last used ("2 active · 3h"), as a mail list ends
 * a row with its time. The Mac's picker and the phone's list say it, each time as its Cell rows do.
 */
import { activeCount } from "../words/awake.ts";

/** One of a project's Cells, as the row reads it. */
export interface ProjectCell {
  /** When the person last wrote to it, in epoch milliseconds; null when its chat has no time. */
  readonly usedAt: number | null;
  /** Neither settled nor snoozed. */
  readonly awake: boolean;
}

/** `cells`' line, the time said by `age` (epoch ms in, "3h" out); null for a project never used. */
export function projectSignal(
  cells: Iterable<ProjectCell>,
  age: (atMs: number) => string,
): string | null {
  let awake = 0;
  let usedAt: number | null = null;
  for (const cell of cells) {
    if (cell.awake) awake += 1;
    if (cell.usedAt !== null && (usedAt === null || cell.usedAt > usedAt)) usedAt = cell.usedAt;
  }
  const parts = [
    ...(awake > 0 ? [activeCount(awake)] : []),
    ...(usedAt === null ? [] : [age(usedAt)]),
  ];
  return parts.length === 0 ? null : parts.join(" · ");
}
