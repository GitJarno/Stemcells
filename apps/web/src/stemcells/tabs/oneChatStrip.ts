/**
 * One chat's page strip: maps the open column stage's Cells (and Aski, when enabled) onto
 * `TabPager` with stable page and pane ids, so adjacent chats stay mounted off stage and a
 * two-finger swipe moves between them on the compositor with zero remounts.
 */
import { useSyncExternalStore } from "react";

import type { ColumnCell } from "../rail/columnLine";
import type { CellRef, Tab } from "./layout";
import { visit } from "./pager";

function sameCell(left: ColumnCell, right: ColumnCell): boolean {
  return left.environmentId === right.environmentId && left.threadId === right.threadId;
}

const CELL_PAGE_PREFIX = "cell:";

/** Stable page id for a chat on One chat's strip (shared across draft promotion). */
export function cellPageId(cell: {
  readonly environmentId: string;
  readonly threadId: string;
}): string {
  return `${CELL_PAGE_PREFIX}${cell.environmentId}/${cell.threadId}`;
}

/** Reads `{ environmentId, threadId }` back from a chat page id; null for non-cell pages (Aski). */
export function parseCellPageId(pageId: string): ColumnCell | null {
  if (!pageId.startsWith(CELL_PAGE_PREFIX)) return null;
  const rest = pageId.slice(CELL_PAGE_PREFIX.length);
  const slash = rest.indexOf("/");
  if (slash <= 0 || slash === rest.length - 1) return null;
  return {
    environmentId: rest.slice(0, slash),
    threadId: rest.slice(slash + 1),
  };
}

export interface OneChatStrip {
  readonly pageIds: readonly string[];
  readonly activePageId: string | null;
  readonly cellsByPageId: ReadonlyMap<string, CellRef>;
}

/**
 * Builds One chat's ordered page strip: Aski first when enabled, then the open stage's Cells in
 * column order. A current chat outside the open stage (a draft, or a chat from another stage or
 * project) stands right before the stage's list so swiping left enters the list's first Cell.
 */
export function oneChatPageStrip(input: {
  readonly askiId: string | null;
  readonly activeIsAski: boolean;
  readonly frontCell: CellRef | null;
  readonly lineCells: ReadonlyArray<ColumnCell>;
  readonly fallbackTabId: string | null;
}): OneChatStrip {
  const pageIds: string[] = [];
  const cellsByPageId = new Map<string, CellRef>();
  const seen = new Set<string>();

  if (input.askiId !== null) {
    pageIds.push(input.askiId);
    seen.add(input.askiId);
  }

  const frontPageId = input.frontCell === null ? null : cellPageId(input.frontCell);
  const frontInLine =
    input.frontCell !== null && input.lineCells.some((cell) => sameCell(cell, input.frontCell!));

  if (input.frontCell !== null && frontPageId !== null && !frontInLine) {
    pageIds.push(frontPageId);
    seen.add(frontPageId);
    cellsByPageId.set(frontPageId, input.frontCell);
  } else if (input.frontCell === null && !input.activeIsAski && input.fallbackTabId !== null) {
    pageIds.push(input.fallbackTabId);
    seen.add(input.fallbackTabId);
  }

  for (const lineCell of input.lineCells) {
    const id = cellPageId(lineCell);
    if (seen.has(id)) continue;
    seen.add(id);
    pageIds.push(id);
    const cell: CellRef =
      input.frontCell !== null && sameCell(input.frontCell, lineCell)
        ? input.frontCell
        : { environmentId: lineCell.environmentId, threadId: lineCell.threadId, draftId: null };
    cellsByPageId.set(id, cell);
  }

  const activePageId =
    input.activeIsAski && input.askiId !== null
      ? input.askiId
      : (frontPageId ?? input.fallbackTabId);

  return { pageIds, activePageId, cellsByPageId };
}

/** Deterministic pane id for a One chat page, stable whether the page is off stage or on stage. */
export function oneChatPaneId(pageId: string): string {
  return `${pageId}:pane`;
}

// Small cache keyed by pageId so TabPage receives a referentially stable Tab across renders.
const tabCache = new Map<string, { readonly draftId: string | null; readonly tab: Tab }>();
const MAX_CACHED_TABS = 128;

/** Single-pane Tab wrapper with deterministic ids so swiping onto a mounted chat never remounts it. */
export function oneChatTabOf(pageId: string, cell: CellRef): Tab {
  const cached = tabCache.get(pageId);
  if (cached !== undefined && cached.draftId === cell.draftId) return cached.tab;
  const paneId = oneChatPaneId(pageId);
  const tab: Tab = {
    id: pageId,
    rows: [
      {
        id: `${pageId}:row`,
        columns: [{ id: `${pageId}:col`, panes: [{ id: paneId, cell }] }],
      },
    ],
    focusedPaneId: paneId,
  };
  if (tabCache.size >= MAX_CACHED_TABS) {
    const oldest = tabCache.keys().next().value;
    if (oldest !== undefined) tabCache.delete(oldest);
  }
  tabCache.set(pageId, { draftId: cell.draftId, tab });
  return tab;
}

/** Neighboring server Cells around `activePageId` (+1, -1, +2, -2) to warm before a swipe. */
export function neighborCellsOf(
  pageIds: readonly string[],
  activePageId: string | null,
  cellsByPageId: ReadonlyMap<string, CellRef>,
): CellRef[] {
  if (activePageId === null) return [];
  const index = pageIds.indexOf(activePageId);
  if (index < 0) return [];
  const result: CellRef[] = [];
  for (const step of [1, -1, 2, -2]) {
    const id = pageIds[index + step];
    if (id === undefined) continue;
    const cell = cellsByPageId.get(id);
    if (cell !== undefined && cell.draftId === null) result.push(cell);
  }
  return result;
}

/** The Cell to advance to after settling `settled`: the next one in the list, or the previous if last. */
export function nextCellAfterSettle(
  lineCells: ReadonlyArray<ColumnCell>,
  settled: ColumnCell,
): ColumnCell | null {
  const index = lineCells.findIndex(
    (cell) => cell.environmentId === settled.environmentId && cell.threadId === settled.threadId,
  );
  if (index >= 0) {
    return lineCells[index + 1] ?? lineCells[index - 1] ?? null;
  }
  return (
    lineCells.find(
      (cell) => cell.environmentId !== settled.environmentId || cell.threadId !== settled.threadId,
    ) ?? null
  );
}

let oneChatVisited: readonly string[] = [];
const visitedListeners = new Set<() => void>();

/** Records a visit to `pageId` on One chat's strip so recent chats stay mounted off stage. */
export function recordOneChatVisit(pageId: string, pageIds: readonly string[]): void {
  const next = visit(oneChatVisited, pageId, pageIds);
  if (
    next.length === oneChatVisited.length &&
    next.every((id, index) => id === oneChatVisited[index])
  ) {
    return;
  }
  oneChatVisited = next;
  for (const listener of visitedListeners) listener();
}

function subscribeVisited(listener: () => void): () => void {
  visitedListeners.add(listener);
  return () => {
    visitedListeners.delete(listener);
  };
}

export function useOneChatVisited(): readonly string[] {
  return useSyncExternalStore(
    subscribeVisited,
    () => oneChatVisited,
    () => [],
  );
}
