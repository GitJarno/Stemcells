/**
 * Upstream's thread row, in the parts the column's rows draw (`rail/Cells.tsx`): a chat's age
 * and its project's mark. The layout is ours; each part is the sidebar's own, so a sync brings
 * its changes.
 */
import { scopeProjectRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import type { EnvironmentId, ProjectId } from "@t3tools/contracts";
import { snoozeWakeLabel } from "@t3tools/client-runtime/state/thread-settled";
import {
  resolveSettledThreadTimestamp,
  resolveThreadActivityTimestamp,
} from "@t3tools/client-runtime/state/thread-sort";
import { useNowMinute } from "../../hooks/useNowMinute";
import { useProject, useQuietThreadShell } from "../../state/entities";
import { formatRelativeTimeLabel } from "../../timestampFormat";
import { ProjectMark } from "../project/ProjectMark";
import type { CellRef } from "../tabs/layout";
import { useCellDriver } from "./providers";
import { threadRefOf } from "./routes";
import { isSettingUp, useCellUnseen } from "./status";

export type CellShell = EnvironmentThreadShell;

export function useCellShell(cell: CellRef): CellShell | null {
  return useQuietThreadShell(threadRefOf(cell));
}

/** What an awake row's light reads of its chat: its provider, and whether its last landing is unseen. */
export function useCellLightFacts(cell: CellRef): {
  readonly driver: string | null;
  readonly unseen: boolean;
} {
  return { driver: useCellDriver(cell), unseen: useCellUnseen(cell) };
}

/** "now", "5m", "3h": an age as the sidebar's rows shorten upstream's label. */
export function compactAge(at: string, nowMs: number): string {
  const label = formatRelativeTimeLabel(at, nowMs);
  return label === "just now" ? "now" : label.endsWith(" ago") ? label.slice(0, -4) : label;
}

/** How long until a timed sleep wakes, as upstream's snoozed rows say it: "40m", "3h", "2d". */
export function wakeIn(at: string, nowMs: number): string {
  return snoozeWakeLabel(at, { now: new Date(nowMs).toISOString() });
}

/** What a Cell's age counts from: its latest message or reply, as the sidebar's, or its settle. */
export function cellAgeAt(shell: CellShell, settled: boolean): string | null {
  return settled ? resolveSettledThreadTimestamp(shell) : resolveThreadActivityTimestamp(shell);
}

/** What the row says where upstream's says when: "Setting up" while its worktree is, else its age. */
export function cellWhen(shell: CellShell, settled: boolean, nowMs: number): string | null {
  if (isSettingUp(shell)) return "Setting up";
  const at = cellAgeAt(shell, settled);
  return at === null ? null : compactAge(at, nowMs);
}

export function CellAge(props: { shell: CellShell; settled?: boolean }) {
  const nowMinute = useNowMinute();
  return cellWhen(props.shell, props.settled === true, Date.parse(`${nowMinute}:00.000Z`));
}

/** A row's project mark in px: the size of the sidebar's own. */
const ROW_MARK = 16;

/** The project's icon alone, as a row marks it; none for a chat without a project. */
export function CellProjectMark(props: { shell: CellShell }) {
  const { environmentId, projectId } = props.shell;
  return <CellProjectMarkOf environmentId={environmentId} projectId={projectId} />;
}

/** A row's project mark by the project's own id: a planned row's, before its chat is known here. */
export function CellProjectMarkOf(props: { environmentId: string; projectId: string }) {
  const project = useProject(
    scopeProjectRef(props.environmentId as EnvironmentId, props.projectId as ProjectId),
  );
  if (project === null || project.isScratch) return null;
  return (
    <span data-cells-row-project="">
      <ProjectMark project={project} size={ROW_MARK} />
    </span>
  );
}
