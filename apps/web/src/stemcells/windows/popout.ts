/**
 * Native window pop-out, merge, and bring-here actions for both One chat (vanilla) and Panes
 * layouts, backed by Stemcells' multi-window host (`moves.ts`, `wire.ts`).
 */
import { useEffect, useState } from "react";

import { paneShowing, type CellRef } from "../tabs/layout";
import { readFallbackCells } from "../upstream/thread";
import { randomUUID, toastManager } from "../upstream/ui";
import { displayOf, screenOrder, windowById, type Arrangement, type Placed } from "./arrangement";
import { windowsBridge } from "./bridge";
import { carrying } from "./carrying";
import { revealElsewhere } from "./elsewhere";
import { bringCellToWindow, mergeWindowInto, openCellWindow } from "./moves";
import { cascaded } from "./newWindow";
import { commitMove, readSnapshot } from "./wire";

export const POPOUT_SHORTCUT = "mod+alt+t";

export interface WindowRole {
  readonly desktop: boolean;
  readonly many: boolean;
  readonly isLead: boolean;
}

const SINGLE_BROWSER: WindowRole = { desktop: false, many: false, isLead: true };

function roleOf(arrangement: Arrangement, here: string): WindowRole {
  return {
    desktop: true,
    many: arrangement.windows.length > 1,
    isLead: arrangement.lead === null || arrangement.lead === here,
  };
}

/** Whether we are in the desktop app, whether 2+ windows are open, and whether this one is main. */
export function useWindowRole(): WindowRole {
  const bridge = windowsBridge();
  const [role, setRole] = useState<WindowRole>(() =>
    bridge
      ? { desktop: true, many: bridge.boot.others.length > 0, isLead: bridge.boot.lead }
      : SINGLE_BROWSER,
  );
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Read the window arrangement on mount and each arrangement/lead change; ignore answers after unmount.
  useEffect(() => {
    if (!bridge) return;
    let asked = 0;
    const read = () => {
      asked += 1;
      const ticket = asked;
      void bridge.snapshot().then((snapshot) => {
        if (ticket !== asked) return;
        setRole(roleOf(readSnapshot(snapshot).arrangement, bridge.boot.id));
      });
    };
    read();
    const stopArranged = bridge.onArranged(read);
    const stopLead = bridge.onLead(read);
    return () => {
      asked += 1;
      stopArranged();
      stopLead();
    };
  }, [bridge]);
  return role;
}

function isOpenAnywhere(arrangement: Arrangement, cell: CellRef): boolean {
  return arrangement.windows.some((window) => paneShowing(window.workspace, cell) !== null);
}

function pickFallback(arrangement: Arrangement, cell: CellRef): CellRef | null {
  return (
    readFallbackCells(cell).find((candidate) => !isOpenAnywhere(arrangement, candidate)) ?? null
  );
}

function cascadedTarget(
  from: Placed,
  displays: ReturnType<typeof readSnapshot>["displays"],
  id: string,
) {
  const frame = cascaded(from.frame, displays);
  const display = displayOf(frame, displays)?.key ?? from.display;
  return { id, frame, display };
}

function mainWindowId(arrangement: Arrangement, here: string): string | null {
  if (arrangement.windows.length < 2) return null;
  if (arrangement.lead && arrangement.lead !== here) return arrangement.lead;
  return screenOrder(arrangement.windows.filter((window) => window.id !== here))[0]?.id ?? null;
}

/**
 * Opens `cell` in its own native window (cascaded from this one), or brings its existing window
 * forward if it is already open elsewhere. In a single-chat window, leaves the original window on
 * another available Cell so neither window goes blank.
 */
export async function popOutCell(cell: CellRef): Promise<boolean> {
  const bridge = windowsBridge();
  if (!bridge || carrying()) return false;
  if (revealElsewhere(cell)) return true;
  const id = randomUUID();
  const ids = {
    tab: randomUUID(),
    row: randomUUID(),
    column: randomUUID(),
    pane: randomUUID(),
  };
  let needsAnotherCell = false;
  const moved = await commitMove((seen) => {
    needsAnotherCell = false;
    const from = windowById(seen.arrangement, bridge.boot.id);
    if (!from) return null;
    const to = cascadedTarget(from, seen.displays, id);
    const fallback = pickFallback(seen.arrangement, cell);
    const next = openCellWindow(seen.arrangement, cell, to, ids, fallback);
    if (next === null && fallback === null) needsAnotherCell = true;
    return next;
  });
  if (moved === null && needsAnotherCell) {
    toastManager.add({
      type: "info",
      title: "Can't open in a new window",
      description: "Start another Cell first so this window isn't left empty.",
    });
  }
  return moved !== null;
}

/**
 * Shortcut action for a single-tab window (⌥⌘T): pops `cell` out from the main window, or merges
 * a secondary window straight back into the main window.
 */
export async function popOutOrMerge(cell: CellRef): Promise<boolean> {
  const bridge = windowsBridge();
  if (!bridge || carrying()) return false;
  const here = bridge.boot.id;
  const { arrangement } = readSnapshot(await bridge.snapshot());
  if (arrangement.windows.length > 1 && arrangement.lead !== null && arrangement.lead !== here) {
    return mergeIntoMainWindow();
  }
  return popOutCell(cell);
}

/** Merges this window's tabs into the main (lead) window, keeping this window's active chat in front. */
export async function mergeIntoMainWindow(): Promise<boolean> {
  const bridge = windowsBridge();
  if (!bridge || carrying()) return false;
  const here = bridge.boot.id;
  const moved = await commitMove(({ arrangement }) => {
    const targetId = mainWindowId(arrangement, here);
    return targetId ? mergeWindowInto(arrangement, here, targetId) : null;
  });
  return moved !== null;
}

/** Moves a Cell currently open in another window into this window and brings it forward here. */
export async function bringCellHere(cell: CellRef): Promise<boolean> {
  const bridge = windowsBridge();
  if (!bridge || carrying()) return false;
  const here = bridge.boot.id;
  const ids = { tab: randomUUID(), row: randomUUID(), column: randomUUID() };
  const moved = await commitMove(({ arrangement }) =>
    bringCellToWindow(arrangement, cell, here, ids),
  );
  return moved !== null;
}
