/**
 * The Mac's layouts: One chat (the default, T3's own) or Panes. One chat changes how a chat lands
 * and shows the focused pane alone, never the tabs, so Panes comes back as it left them. Kept in
 * local storage: every window of the app on this device reads the same.
 */
import { useSyncExternalStore } from "react";

import { isAskiTab } from "./askiTab";
import {
  activateTab,
  activeTab,
  openTab,
  panesOf,
  setCell,
  type Land,
  type Tab,
  type Workspace,
} from "./layout";

const STORAGE_KEY = "stemcells.panes";
const ON = "on";

const listeners = new Set<() => void>();

/** Whether the chat in front is the only one: true unless the person turned Panes on. */
export function readOneChat(): boolean {
  try {
    return typeof localStorage === "undefined" || localStorage.getItem(STORAGE_KEY) !== ON;
  } catch {
    return true;
  }
}

export function setPanesOn(on: boolean): void {
  try {
    if (on) localStorage.setItem(STORAGE_KEY, ON);
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage refused: the layout holds in this window until it reloads.
  }
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const elsewhere = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY || event.key === null) listener();
  };
  if (typeof window !== "undefined") window.addEventListener("storage", elsewhere);
  return () => {
    listeners.delete(listener);
    if (typeof window !== "undefined") window.removeEventListener("storage", elsewhere);
  };
}

export function useOneChat(): boolean {
  return useSyncExternalStore(subscribe, readOneChat, () => true);
}

/**
 * The Cells' tab in front: the active one, or with Aski in front the Cells' tab last turned to
 * (`visited`, the latest first), as Aski's button turns back to it.
 */
export function frontCellTab(workspace: Workspace, visited: ReadonlyArray<string>): Tab | null {
  const active = activeTab(workspace);
  if (active && !isAskiTab(active)) return active;
  const cells = workspace.tabs.filter((tab) => !isAskiTab(tab));
  for (const id of visited) {
    const tab = cells.find((each) => each.id === id);
    if (tab) return tab;
  }
  return cells[0] ?? null;
}

/**
 * One chat's landing: a chat no pane shows takes the place of the one in front. Aski's chat
 * never gives up its place: with Aski in front, the Cells' tab in front takes it, or a tab
 * opens for it.
 */
export const showInFront =
  (visited: ReadonlyArray<string>): Land =>
  (workspace, cell, ids) => {
    const shown = frontCellTab(workspace, visited);
    if (!shown) return openTab(workspace, ids, cell);
    return setCell(activateTab(workspace, shown.id), shown.focusedPaneId, cell);
  };

/** A tab as One chat shows it: its focused pane alone, in the row and column that hold it. */
export function focusedAlone(tab: Tab): Tab {
  if (panesOf(tab).length === 1) return tab;
  for (const row of tab.rows) {
    for (const column of row.columns) {
      const pane = column.panes.find((each) => each.id === tab.focusedPaneId);
      if (pane) return { ...tab, rows: [{ ...row, columns: [{ ...column, panes: [pane] }] }] };
    }
  }
  return tab;
}
