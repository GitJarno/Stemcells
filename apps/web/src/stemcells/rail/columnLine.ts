/**
 * The open column stage's ordered Cells and the Cell a swipe is aimed at, shared between the
 * column (`Cells.tsx`) and One chat's pager (`CellWorkspace.tsx`) without re-rendering either on
 * unrelated updates.
 */
import { useSyncExternalStore } from "react";

import type { ColumnStage } from "./column";

export interface ColumnCell {
  readonly environmentId: string;
  readonly threadId: string;
}

export interface ColumnLine {
  readonly stage: ColumnStage;
  readonly cells: ReadonlyArray<ColumnCell>;
}

const EMPTY_LINE: ColumnLine = { stage: "awake", cells: [] };

let line: ColumnLine = EMPTY_LINE;
const lineListeners = new Set<() => void>();

function sameCells(a: ReadonlyArray<ColumnCell>, b: ReadonlyArray<ColumnCell>): boolean {
  if (a.length !== b.length) return false;
  for (let index = 0; index < a.length; index += 1) {
    const left = a[index]!;
    const right = b[index]!;
    if (left.environmentId !== right.environmentId || left.threadId !== right.threadId) {
      return false;
    }
  }
  return true;
}

/** Publishes the open stage's ordered Cells; silent when nothing in the order changed. */
export function publishColumnLine(stage: ColumnStage, cells: ReadonlyArray<ColumnCell>): void {
  if (line.stage === stage && sameCells(line.cells, cells)) return;
  line = { stage, cells };
  for (const listener of lineListeners) listener();
}

export function readColumnLine(): ColumnLine {
  return line;
}

function subscribeLine(listener: () => void): () => void {
  lineListeners.add(listener);
  return () => {
    lineListeners.delete(listener);
  };
}

export function useColumnLine(): ColumnLine {
  return useSyncExternalStore(subscribeLine, readColumnLine, () => EMPTY_LINE);
}

let aimedThreadId: string | null = null;
const aimListeners = new Set<() => void>();

/** The Cell a chat swipe is headed for, so its row lights before the route updates; null at rest. */
export function setColumnAim(threadId: string | null): void {
  if (aimedThreadId === threadId) return;
  aimedThreadId = threadId;
  for (const listener of aimListeners) listener();
}

function subscribeAim(listener: () => void): () => void {
  aimListeners.add(listener);
  return () => {
    aimListeners.delete(listener);
  };
}

/**
 * Whether `threadId`'s row is lit: the swipe's target while one is under way, else the route's.
 * Returning the final boolean keeps every untouched row out of re-rendering when the aim moves.
 */
export function useColumnLit(threadId: string, routeNames: boolean): boolean {
  return useSyncExternalStore(
    subscribeAim,
    () => (aimedThreadId === null ? routeNames : aimedThreadId === threadId),
    () => routeNames,
  );
}

/** Scrolls the open stage's list just enough to show the row, never the stages sideways. */
export function bringRowIntoView(stage: ColumnStage, threadId: string): void {
  if (typeof document === "undefined") return;
  const page = document.querySelector(`[data-cells-page="${stage}"]`);
  const row = page?.querySelector(`[data-cells-thread="${CSS.escape(threadId)}"]`);
  if (!page || !row) return;
  const pageBox = page.getBoundingClientRect();
  const rowBox = row.getBoundingClientRect();
  if (rowBox.top < pageBox.top) page.scrollTop -= pageBox.top - rowBox.top;
  else if (rowBox.bottom > pageBox.bottom) page.scrollTop += rowBox.bottom - pageBox.bottom;
}
