/**
 * Moves between windows: a tab torn off into a window of its own or joined
 * to another strip, a chat carried to another pane, strip or window, a
 * window closed, and any of them taken back.
 */
import { askiTabOf, isAskiTab } from "../tabs/askiTab";
import {
  activateTab,
  arriving,
  closePane,
  closeTab,
  focusPane,
  insertTab,
  joinTab,
  paneShowing,
  panesOf,
  placePane,
  type CellRef,
  type PaneSide,
  type Tab,
  type Workspace,
} from "../tabs/layout";
import {
  askiFirst,
  leadAfter,
  moved,
  problemsOf,
  samePlace,
  shapeOf,
  windowById,
  windowHoldingPane,
  windowHoldingTab,
  type Arrangement,
  type Moved,
  type Placed,
  type Rect,
} from "./arrangement";

/** A window a move opens: its id and where it lands. */
export interface NewWindow {
  readonly id: string;
  readonly frame: Rect;
  readonly display: string;
}

/** Ids for the tab, row and column a carried chat may need. */
export interface NewTabIds {
  readonly tab: string;
  readonly row: string;
  readonly column: string;
}

/** Ids for opening a chat in a new window, including a pane id when creating or replacing a pane. */
export interface NewCellTabIds extends NewTabIds {
  readonly pane: string;
}

function windowHoldingCell(arrangement: Arrangement, cell: CellRef) {
  for (const window of arrangement.windows) {
    const found = paneShowing(window.workspace, cell);
    if (found) return { window, ...found };
  }
  return null;
}

function singleCellTab(ids: NewCellTabIds, cell: CellRef): Tab {
  return {
    id: ids.tab,
    rows: [{ id: ids.row, columns: [{ id: ids.column, panes: [{ id: ids.pane, cell }] }] }],
    focusedPaneId: ids.pane,
  };
}

/** Where a tab may sit in a strip: Aski's first, every other after it. */
function slotFor(workspace: Workspace, tab: Tab, index: number): number {
  if (isAskiTab(tab)) return 0;
  return Math.max(index, askiTabOf(workspace) ? 1 : 0);
}

function withTab(workspace: Workspace, tab: Tab, index: number): Workspace {
  return activateTab(insertTab(workspace, tab, slotFor(workspace, tab, index)), tab.id);
}

function opened(window: NewWindow, tab: Tab): Placed {
  return { ...window, fullScreen: false, workspace: { tabs: [tab], activeTabId: tab.id } };
}

/**
 * Changes some windows' workspaces; a window other than `front` left with no
 * tabs closes. `front` comes forward.
 */
function change(
  arrangement: Arrangement,
  workspaces: ReadonlyMap<string, Workspace>,
  open: ReadonlyArray<Placed>,
  front: string,
): Moved {
  const changed: Placed[] = [];
  const close: string[] = [];
  for (const [id, workspace] of workspaces) {
    const window = windowById(arrangement, id)!;
    if (workspace.tabs.length === 0 && id !== front) close.push(id);
    else changed.push({ ...window, workspace });
  }
  return moved(arrangement, {
    open,
    change: changed,
    close,
    front,
    lead: leadAfter(arrangement, new Set(close), front),
    memories: arrangement.memories,
  });
}

/** Tears a tab off into a new window. A window's only tab doesn't tear: the window moves. */
export function tear(arrangement: Arrangement, tabId: string, to: NewWindow): Moved | null {
  const source = windowHoldingTab(arrangement, tabId);
  if (!source || source.workspace.tabs.length < 2 || windowById(arrangement, to.id)) return null;
  const tab = source.workspace.tabs.find((candidate) => candidate.id === tabId)!;
  return change(
    arrangement,
    new Map([[source.id, closeTab(source.workspace, tabId)]]),
    [opened(to, tab)],
    to.id,
  );
}

/** Joins a tab to another window's strip at `index`, where it becomes the active tab. */
export function join(
  arrangement: Arrangement,
  tabId: string,
  toWindowId: string,
  index: number,
): Moved | null {
  const source = windowHoldingTab(arrangement, tabId);
  const target = windowById(arrangement, toWindowId);
  if (!source || !target || source.id === target.id) return null;
  const tab = source.workspace.tabs.find((candidate) => candidate.id === tabId)!;
  return change(
    arrangement,
    new Map([
      [source.id, closeTab(source.workspace, tabId)],
      [target.id, withTab(target.workspace, tab, index)],
    ]),
    [],
    target.id,
  );
}

/**
 * Where a carried chat goes: beside a pane, into a strip as a tab, to the
 * end of a tab, or out as a window.
 */
export type CarryTarget =
  | {
      readonly kind: "pane";
      readonly anchor: string;
      readonly side: PaneSide;
      readonly column: string;
      /** How wide the anchor's row shows (its grid's width), for room beside it. */
      readonly rowWidth: number;
    }
  | {
      readonly kind: "strip";
      readonly window: string;
      readonly index: number;
      readonly ids: NewTabIds;
    }
  | {
      readonly kind: "tab";
      readonly tabId: string;
      readonly column: string;
      /** How wide the tab's row shows in its window, for room beside its last pane. */
      readonly rowWidth: number;
    }
  | { readonly kind: "window"; readonly window: NewWindow; readonly ids: NewTabIds };

/**
 * Carries a chat (a pane) to another place. Aski's chat stays in Aski's tab,
 * which takes no other. The only chat of a window's only tab doesn't carry
 * out into a window: that window moves.
 */
export function carry(arrangement: Arrangement, paneId: string, to: CarryTarget): Moved | null {
  const found = windowHoldingPane(arrangement, paneId);
  if (!found || isAskiTab(found.tab)) return null;
  const source = found.window;
  const workspaces = new Map([[source.id, closePane(source.workspace, paneId)]]);
  const workspaceOf = (window: Placed) => workspaces.get(window.id) ?? window.workspace;
  const tabOf = (ids: NewTabIds): Tab => ({
    id: ids.tab,
    rows: [{ id: ids.row, columns: [{ id: ids.column, panes: [arriving(found.pane)] }] }],
    focusedPaneId: found.pane.id,
  });

  if (to.kind === "window") {
    const alone = source.workspace.tabs.length === 1 && panesOf(found.tab).length === 1;
    if (alone || windowById(arrangement, to.window.id)) return null;
    return change(arrangement, workspaces, [opened(to.window, tabOf(to.ids))], to.window.id);
  }
  if (to.kind === "strip") {
    const target = windowById(arrangement, to.window);
    if (!target) return null;
    workspaces.set(target.id, withTab(workspaceOf(target), tabOf(to.ids), to.index));
    return change(arrangement, workspaces, [], target.id);
  }
  if (to.kind === "tab") {
    const target = windowHoldingTab(arrangement, to.tabId);
    const into = target?.workspace.tabs.find((tab) => tab.id === to.tabId);
    if (!target || !into || into.id === found.tab.id || isAskiTab(into)) return null;
    workspaces.set(
      target.id,
      joinTab(workspaceOf(target), into.id, found.pane, to.column, to.rowWidth),
    );
    // The person stays on the tab the chat left, in its window: a tab sprung
    // open on the way gives the stage back. That tab gone with its last chat,
    // they follow the chat.
    const left = workspaceOf(source);
    if (left.tabs.some((tab) => tab.id === found.tab.id)) {
      workspaces.set(source.id, activateTab(left, found.tab.id));
      return change(arrangement, workspaces, [], source.id);
    }
    workspaces.set(target.id, focusPane(workspaceOf(target), paneId));
    return change(arrangement, workspaces, [], target.id);
  }
  const anchor = windowHoldingPane(arrangement, to.anchor);
  if (!anchor || to.anchor === paneId || isAskiTab(anchor.tab)) return null;
  const placed = placePane(
    workspaceOf(anchor.window),
    found.pane,
    to.anchor,
    to.side,
    to.column,
    to.rowWidth,
  );
  // Over the near half of the pane it sits beside, the chat lands where it was: no move.
  if (anchor.window.id === source.id && shapeOf(placed) === shapeOf(source.workspace)) return null;
  workspaces.set(anchor.window.id, placed);
  return change(arrangement, workspaces, [], anchor.window.id);
}

/**
 * Closes a window and its tabs; their chats stay in the sidebar. Aski's tab
 * goes home to the lead window. The last window doesn't close here: its
 * record stays for the next window the app opens.
 */
export function closeWindow(arrangement: Arrangement, windowId: string): Moved | null {
  const window = windowById(arrangement, windowId);
  if (!window || arrangement.windows.length < 2) return null;
  const closing = new Set([windowId]);
  const lead = leadAfter(arrangement, closing, null)!;
  const aski = askiTabOf(window.workspace);
  const home = windowById(arrangement, lead)!;
  return moved(arrangement, {
    open: [],
    change: aski ? [{ ...home, workspace: insertTab(home.workspace, aski, 0) }] : [],
    close: [windowId],
    front: null,
    lead,
    memories: arrangement.memories,
  });
}

/**
 * Opens `cell` in a new window at `to`. An inactive Cell opens straight in `to` without changing
 * existing windows; a Cell in a multi-tab or split window tears or carries out; the sole Cell of
 * a One-chat window moves out while `fallbackCell` takes its place in the original window.
 */
export function openCellWindow(
  arrangement: Arrangement,
  cell: CellRef,
  to: NewWindow,
  ids: NewCellTabIds,
  fallbackCell: CellRef | null = null,
): Moved | null {
  if (windowById(arrangement, to.id)) return null;
  const held = windowHoldingCell(arrangement, cell);
  if (!held) {
    return change(arrangement, new Map(), [opened(to, singleCellTab(ids, cell))], to.id);
  }
  if (isAskiTab(held.tab)) return null;
  if (held.window.workspace.tabs.length > 1 && panesOf(held.tab).length === 1) {
    return tear(arrangement, held.tab.id, to);
  }
  if (panesOf(held.tab).length > 1) {
    return carry(arrangement, held.pane.id, { kind: "window", window: to, ids });
  }
  if (!fallbackCell || windowHoldingCell(arrangement, fallbackCell) !== null) return null;
  // Keep `held.pane.id` on the popped-out chat and give the replacement pane `ids.pane`, so Undo
  // Move restores `held.pane` (and any draft sent while popped out) straight back to the source.
  const replacementTab: Tab = {
    ...held.tab,
    rows: held.tab.rows.map((row) => ({
      ...row,
      columns: row.columns.map((column) => ({
        ...column,
        panes: column.panes.map((pane) =>
          pane.id === held.pane.id ? { id: ids.pane, cell: fallbackCell } : pane,
        ),
      })),
    })),
    focusedPaneId: ids.pane,
  };
  const poppedTab: Tab = {
    id: ids.tab,
    rows: [{ id: ids.row, columns: [{ id: ids.column, panes: [arriving(held.pane)] }] }],
    focusedPaneId: held.pane.id,
  };
  const sourceWorkspace: Workspace = {
    tabs: [replacementTab],
    activeTabId: replacementTab.id,
  };
  return change(
    arrangement,
    new Map([[held.window.id, sourceWorkspace]]),
    [opened(to, poppedTab)],
    to.id,
  );
}

/**
 * Merges every tab of `fromWindowId` into `intoWindowId`, keeping `fromWindowId`'s active tab in
 * front so the chat the person was looking at stays visible in the merged window.
 */
export function mergeWindowInto(
  arrangement: Arrangement,
  fromWindowId: string,
  intoWindowId: string,
): Moved | null {
  const from = windowById(arrangement, fromWindowId);
  const target = windowById(arrangement, intoWindowId);
  if (!from || !target || from.id === target.id || from.workspace.tabs.length === 0) return null;
  const tabs = askiFirst([...target.workspace.tabs, ...from.workspace.tabs]);
  const activeTabId =
    (from.workspace.activeTabId && tabs.some((tab) => tab.id === from.workspace.activeTabId)
      ? from.workspace.activeTabId
      : target.workspace.activeTabId) ??
    tabs[0]?.id ??
    null;
  return change(
    arrangement,
    new Map([
      [from.id, { tabs: [], activeTabId: null }],
      [target.id, { tabs, activeTabId }],
    ]),
    [],
    target.id,
  );
}

/** Moves a Cell open in another window into `toWindowId` and brings it forward there. */
export function bringCellToWindow(
  arrangement: Arrangement,
  cell: CellRef,
  toWindowId: string,
  ids: NewTabIds,
): Moved | null {
  const held = windowHoldingCell(arrangement, cell);
  const target = windowById(arrangement, toWindowId);
  if (!held || !target || held.window.id === target.id || isAskiTab(held.tab)) return null;
  if (panesOf(held.tab).length === 1) {
    return join(arrangement, held.tab.id, target.id, target.workspace.tabs.length);
  }
  return carry(arrangement, held.pane.id, {
    kind: "strip",
    window: target.id,
    index: target.workspace.tabs.length,
    ids,
  });
}

/** The chat each pane shows now: a draft sent since a move is its thread. */
function cellsNow(arrangement: Arrangement): Map<string, CellRef | null> {
  const cells = new Map<string, CellRef | null>();
  for (const window of arrangement.windows) {
    for (const tab of window.workspace.tabs) {
      for (const pane of panesOf(tab)) cells.set(pane.id, pane.cell);
    }
  }
  return cells;
}

function withCells(workspace: Workspace, cells: ReadonlyMap<string, CellRef | null>): Workspace {
  return {
    ...workspace,
    tabs: workspace.tabs.map((tab) => ({
      ...tab,
      rows: tab.rows.map((row) => ({
        ...row,
        columns: row.columns.map((column) => ({
          ...column,
          panes: column.panes.map((pane) =>
            cells.has(pane.id) ? { ...pane, cell: cells.get(pane.id)! } : pane,
          ),
        })),
      })),
    })),
  };
}

/**
 * Why a move can't be taken back: a window it touched holds something else
 * now (`changed`), or a chat it would bring back is open elsewhere now
 * (`elsewhere`).
 */
export type Refusal = "changed" | "elsewhere";

/**
 * Takes a move back, while every window it touched still holds what the move left there
 * (focus and the active tab aside), and every chat it brings back is in no window it leaves
 * alone: a window closed, then one of its chats opened in another, stays closed. Windows
 * return only where the move placed them; one moved by hand since stays put. Else, why not.
 */
export function undo(current: Arrangement, entry: Moved["undo"]): Moved | Refusal {
  const { before, after } = entry;
  const shape = (window: Placed) => shapeOf(window.workspace);
  const beforeIds = new Set(before.windows.map((window) => window.id));
  const afterIds = new Set(after.windows.map((window) => window.id));
  const opened = after.windows.filter((window) => !beforeIds.has(window.id));
  const closed = before.windows.filter((window) => !afterIds.has(window.id));
  const changed = after.windows.filter((window) => {
    const was = windowById(before, window.id);
    return was !== null && (shape(was) !== shape(window) || !samePlace(was, window));
  });
  const memoriesChanged = JSON.stringify(before.memories) !== JSON.stringify(after.memories);
  // A move that changed nothing is never made, so never kept.
  if (opened.length + closed.length + changed.length === 0 && !memoriesChanged) return "changed";

  const unchangedSince = [...opened, ...changed].every((window) => {
    const now = windowById(current, window.id);
    return now !== null && shape(now) === shape(window);
  });
  if (!unchangedSince || closed.some((window) => windowById(current, window.id))) return "changed";

  const cells = cellsNow(current);
  const restore = changed.map((window): Placed => {
    const was = windowById(before, window.id)!;
    const now = windowById(current, window.id)!;
    const workspace =
      shape(was) === shape(window) ? now.workspace : withCells(was.workspace, cells);
    const place = samePlace(was, window) ? now : was;
    return {
      ...now,
      frame: place.frame,
      display: place.display,
      fullScreen: place.fullScreen,
      workspace,
    };
  });
  const closing = new Set(opened.map((window) => window.id));
  const front = before.windows[0]?.id ?? null;
  const standsAfter = (id: string | null) =>
    id !== null &&
    ((windowById(current, id) !== null && !closing.has(id)) ||
      closed.some((window) => window.id === id));
  const lead = [current.lead, before.lead].find(standsAfter) ?? leadAfter(current, closing, front);
  const back = moved(current, {
    open: closed.map((window) => ({ ...window, workspace: withCells(window.workspace, cells) })),
    change: restore,
    close: [...closing],
    front,
    lead,
    memories: memoriesChanged ? before.memories : current.memories,
  });
  // A chat, tab or pane it brings back that is somewhere else now would be in two places.
  const wrong = new Set(problemsOf(current));
  return problemsOf(back.next).every((problem) => wrong.has(problem)) ? back : "elsewhere";
}
