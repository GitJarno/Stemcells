import { describe, expect, it } from "vite-plus/test";

import { ASKI_TAB_ID } from "../tabs/askiTab";
import { focusPane, panesOf, setCell } from "../tabs/layout";
import {
  applyTransaction,
  problemsOf,
  shapeOf,
  windowById,
  windowHoldingPane,
  type Arrangement,
  type Moved,
} from "./arrangement";
import {
  arrangement,
  askiTab,
  chat,
  frame,
  LAPTOP,
  random,
  randomArrangement,
  randomMove,
  settled,
  tab,
  window,
} from "./fixtures";
import {
  bringCellToWindow,
  carry,
  closeWindow,
  join,
  mergeWindowInto,
  openCellWindow,
  tear,
  undo,
} from "./moves";

/** `undo`, whose every result is checked whole: no tab, pane or chat in two places. */
function undone(current: Arrangement, entry: Moved["undo"]): Moved | null {
  const back = undo(current, entry);
  if (typeof back === "string") return null;
  expect(problemsOf(back.next)).toEqual([]);
  return back;
}

/** The arrangement with chat `thread` opened in a new tab of window `id`, as the sidebar opens one. */
function openChat(current: Arrangement, id: string, thread: string, tabId: string): Arrangement {
  const into = windowById(current, id)!;
  const workspace = { ...into.workspace, tabs: [...into.workspace.tabs, tab(tabId, thread)] };
  return applyTransaction(current, {
    open: [],
    change: [{ ...into, workspace }],
    close: [],
    front: id,
    lead: current.lead,
    memories: current.memories,
  });
}

const holds = (current: Arrangement, thread: string) =>
  current.windows.some((w) =>
    w.workspace.tabs.some((t) => panesOf(t).some((pane) => pane.cell?.threadId === thread)),
  );

const shapes = (a: Arrangement) =>
  Object.fromEntries(a.windows.map((w) => [w.id, [shapeOf(w.workspace), w.frame]]));
const ids = { tab: "t-new", row: "r-new", column: "c-new" };
const where = { id: "w-new", frame: frame(300), display: LAPTOP.key };
const tabIds = (a: Arrangement, id: string) =>
  windowById(a, id)?.workspace.tabs.map((t) => t.id) ?? null;

function twoWindows(): Arrangement {
  return arrangement(
    window("a", frame(0), [askiTab(), tab("a1", "x"), tab("a2", "y", "z")]),
    window("b", frame(1000), [tab("b1", "p"), tab("b2", "q")]),
  );
}

describe("tear", () => {
  it("opens a window holding the tab, in front, and the source shows the right neighbour", () => {
    const start = twoWindows();
    const result = tear(start, "a1", where)!;
    expect(tabIds(result.next, "w-new")).toEqual(["a1"]);
    expect(tabIds(result.next, "a")).toEqual([ASKI_TAB_ID, "a2"]);
    expect(result.next.windows[0]!.id).toBe("w-new");
    expect(result.next.windows[0]!.frame).toEqual(where.frame);
    expect(problemsOf(result.next)).toEqual([]);
  });

  it("shows the left neighbour when the torn tab was last", () => {
    const start = twoWindows();
    const active = {
      ...start.windows[0]!,
      workspace: { ...start.windows[0]!.workspace, activeTabId: "a2" },
    };
    const result = tear({ ...start, windows: [active, start.windows[1]!] }, "a2", where)!;
    expect(windowById(result.next, "a")!.workspace.activeTabId).toBe("a1");
  });

  it("doesn't tear a window's only tab: that window moves instead", () => {
    const start = arrangement(window("a", frame(0), [tab("a1", "x")]));
    expect(tear(start, "a1", where)).toBeNull();
  });

  it("tears Aski's tab off like any other", () => {
    const result = tear(twoWindows(), ASKI_TAB_ID, where)!;
    expect(tabIds(result.next, "w-new")).toEqual([ASKI_TAB_ID]);
  });
});

describe("join", () => {
  it("puts the tab at the slot and makes it active; Aski's tab stays first", () => {
    const result = join(twoWindows(), "b2", "a", 0)!;
    expect(tabIds(result.next, "a")).toEqual([ASKI_TAB_ID, "b2", "a1", "a2"]);
    expect(windowById(result.next, "a")!.workspace.activeTabId).toBe("b2");
    expect(result.next.windows[0]!.id).toBe("a");
  });

  it("puts Aski's tab first in its new strip", () => {
    const result = join(twoWindows(), ASKI_TAB_ID, "b", 2)!;
    expect(tabIds(result.next, "b")).toEqual([ASKI_TAB_ID, "b1", "b2"]);
  });

  it("closes a window its last tab left, and the lead passes on with it", () => {
    const start = arrangement(
      window("a", frame(0), [tab("a1", "x")]),
      window("b", frame(1000), [tab("b1", "y")]),
    );
    const result = join(start, "a1", "b", 9)!;
    expect(result.transaction.close).toEqual(["a"]);
    expect(result.next.lead).toBe("b");
    expect(tabIds(result.next, "b")).toEqual(["b1", "a1"]);
  });

  it("is no move within one window", () => {
    expect(join(twoWindows(), "a1", "a", 2)).toBeNull();
  });
});

describe("carry", () => {
  it("puts a chat on a side of a pane in another window, focused", () => {
    const result = carry(twoWindows(), "a2.z", {
      kind: "pane",
      anchor: "b1.p",
      side: "left",
      column: "c-new",
      rowWidth: 1200,
    })!;
    const b1 = windowById(result.next, "b")!.workspace.tabs[0]!;
    expect(b1.rows[0]!.columns.map((column) => column.panes.map((pane) => pane.id))).toEqual([
      ["a2.z"],
      ["b1.p"],
    ]);
    expect(b1.focusedPaneId).toBe("a2.z");
    expect(panesOf(windowById(result.next, "a")!.workspace.tabs[2]!).map((p) => p.id)).toEqual([
      "a2.y",
    ]);
  });

  it("stacks a chat above or below a pane in its column", () => {
    const result = carry(twoWindows(), "a2.z", {
      kind: "pane",
      anchor: "b1.p",
      side: "above",
      column: "c-new",
      rowWidth: 1200,
    })!;
    const column = windowById(result.next, "b")!.workspace.tabs[0]!.rows[0]!.columns[0]!;
    expect(column.panes.map((pane) => pane.id)).toEqual(["a2.z", "b1.p"]);
  });

  it("is no move when a chat would land where it is", () => {
    const stacked = arrangement(
      window("a", frame(0), [
        {
          id: "a1",
          rows: [
            {
              id: "a1.row",
              columns: [
                {
                  id: "a1.col",
                  panes: [
                    { id: "a1.x", cell: chat("x") },
                    { id: "a1.y", cell: chat("y") },
                  ],
                },
              ],
            },
          ],
          focusedPaneId: "a1.x",
        },
      ]),
    );
    const to = { kind: "pane", anchor: "a1.y", column: "c", rowWidth: 1200 } as const;
    expect(carry(stacked, "a1.x", { ...to, side: "above" })).toBeNull();
    expect(carry(stacked, "a1.x", { ...to, side: "below" })).not.toBeNull();
  });

  it("makes a chat a tab of its own in a strip, and a window of its own in open space", () => {
    const toStrip = carry(twoWindows(), "a2.z", { kind: "strip", window: "b", index: 1, ids })!;
    expect(tabIds(toStrip.next, "b")).toEqual(["b1", "t-new", "b2"]);
    const toWindow = carry(twoWindows(), "a2.z", { kind: "window", window: where, ids })!;
    expect(tabIds(toWindow.next, "w-new")).toEqual(["t-new"]);
    expect(windowHoldingPane(toWindow.next, "a2.z")!.window.id).toBe("w-new");
  });

  it("closes the tab its last chat left, and the window its last tab left", () => {
    const start = arrangement(
      window("a", frame(0), [tab("a1", "x")]),
      window("b", frame(1000), [tab("b1", "y")]),
    );
    const result = carry(start, "a1.x", {
      kind: "pane",
      anchor: "b1.y",
      side: "right",
      column: "c",
      rowWidth: 1200,
    })!;
    expect(result.transaction.close).toEqual(["a"]);
    expect(problemsOf(result.next)).toEqual([]);
  });

  it("keeps Aski's chat in Aski's tab, and Aski's tab to Aski", () => {
    expect(
      carry(twoWindows(), "aski-tab.aski", { kind: "strip", window: "b", index: 0, ids }),
    ).toBeNull();
    expect(
      carry(twoWindows(), "b1.p", {
        kind: "pane",
        anchor: "aski-tab.aski",
        side: "left",
        column: "c",
        rowWidth: 1200,
      }),
    ).toBeNull();
  });

  it("puts a chat at the end of another tab, and the person stays on the tab it left", () => {
    // Aski's tab is on stage, as a tab sprung open on the way would be.
    const result = carry(twoWindows(), "a2.z", {
      kind: "tab",
      tabId: "a1",
      column: "c-new",
      rowWidth: 1200,
    })!;
    const a = windowById(result.next, "a")!.workspace;
    expect(a.tabs[1]!.rows[0]!.columns.map((column) => column.panes.map((p) => p.id))).toEqual([
      ["a1.x"],
      ["a2.z"],
    ]);
    expect(a.tabs[1]!.focusedPaneId).toBe("a1.x");
    expect(a.activeTabId).toBe("a2");
    expect(result.transaction.front).toBe("a");
  });

  it("puts a chat in another window's tab, and neither window's stage changes", () => {
    const result = carry(twoWindows(), "a2.z", {
      kind: "tab",
      tabId: "b2",
      column: "c-new",
      rowWidth: 1200,
    })!;
    const b = windowById(result.next, "b")!.workspace;
    expect(panesOf(b.tabs[1]!).map((p) => p.id)).toEqual(["b2.q", "a2.z"]);
    expect(b.activeTabId).toBe("b1");
    expect(windowById(result.next, "a")!.workspace.activeTabId).toBe("a2");
    expect(result.transaction.front).toBe("a");
  });

  it("brings the person along with a tab's last chat: its new tab on stage, in front, focused", () => {
    const result = carry(twoWindows(), "a1.x", {
      kind: "tab",
      tabId: "b2",
      column: "c-new",
      rowWidth: 1200,
    })!;
    expect(tabIds(result.next, "a")).toEqual([ASKI_TAB_ID, "a2"]);
    const b = windowById(result.next, "b")!.workspace;
    expect(b.activeTabId).toBe("b2");
    expect(b.tabs[1]!.focusedPaneId).toBe("a1.x");
    expect(result.transaction.front).toBe("b");

    const alone = arrangement(
      window("a", frame(0), [tab("a1", "x")]),
      window("b", frame(1000), [tab("b1", "y")]),
    );
    const docked = carry(alone, "a1.x", { kind: "tab", tabId: "b1", column: "c", rowWidth: 1200 })!;
    expect(docked.transaction.close).toEqual(["a"]);
    expect(docked.transaction.front).toBe("b");
    expect(problemsOf(docked.next)).toEqual([]);
  });

  it("takes no chat into its own tab or Aski's, and never Aski's chat", () => {
    const to = (tabId: string) => ({ kind: "tab", tabId, column: "c", rowWidth: 1200 }) as const;
    expect(carry(twoWindows(), "a2.z", to("a2"))).toBeNull();
    expect(carry(twoWindows(), "a2.z", to(ASKI_TAB_ID))).toBeNull();
    expect(carry(twoWindows(), "aski-tab.aski", to("b1"))).toBeNull();
    expect(carry(twoWindows(), "a2.z", to("nowhere"))).toBeNull();
  });

  it("doesn't carry a window's only chat out into a window: that window moves", () => {
    const start = arrangement(window("a", frame(0), [tab("a1", "x")]));
    expect(carry(start, "a1.x", { kind: "window", window: where, ids })).toBeNull();
  });
});

describe("closeWindow", () => {
  it("sends Aski's tab home to the lead, first", () => {
    const start = arrangement(
      window("a", frame(0), [tab("a1", "x")]),
      window("b", frame(1000), [askiTab(), tab("b1", "y")]),
    );
    const result = closeWindow(start, "b")!;
    expect(tabIds(result.next, "a")).toEqual([ASKI_TAB_ID, "a1"]);
    expect(windowById(result.next, "a")!.workspace.activeTabId).toBe("a1");
  });

  it("passes the lead to the front window left", () => {
    const start = arrangement(
      window("a", frame(0), [tab("a1", "x")]),
      window("b", frame(1000), [tab("b1", "y")]),
      window("c", frame(2000), [tab("c1", "z")]),
    );
    expect(closeWindow(start, "a")!.next.lead).toBe("b");
  });

  it("keeps the last window's record for the next window", () => {
    expect(closeWindow(arrangement(window("a", frame(0), [tab("a1", "x")])), "a")).toBeNull();
  });
});

describe("undo", () => {
  it("takes a tear back", () => {
    const start = twoWindows();
    const torn = tear(start, "a1", where)!;
    const back = undone(torn.next, torn.undo)!;
    expect(back.transaction.close).toEqual(["w-new"]);
    expect(settled(back.next)).toEqual(settled(start));
    expect(back.next.windows[0]!.id).toBe("a");
  });

  it("reopens a window the move closed, where it was", () => {
    const start = arrangement(
      window("a", frame(0), [tab("a1", "x")]),
      window("b", frame(1000), [tab("b1", "y")]),
    );
    const joined = join(start, "a1", "b", 1)!;
    const back = undone(joined.next, joined.undo)!;
    expect(back.transaction.open.map((w) => w.id)).toEqual(["a"]);
    expect(settled(back.next)).toEqual(settled(start));
    // The lead stays with the window it passed to: nothing a person sees.
    expect(back.next.lead).toBe("b");
  });

  it("still applies after focus moves, and keeps a draft that became its thread", () => {
    const start = twoWindows();
    const carried = carry(start, "a2.z", { kind: "strip", window: "b", index: 9, ids })!;
    const b = windowById(carried.next, "b")!;
    const sent = { environmentId: "env", threadId: "z", draftId: null };
    const draftBefore = { ...b, workspace: setCell(focusPane(b.workspace, "b1.p"), "a2.z", sent) };
    const now = applyTransaction(carried.next, {
      ...carried.transaction,
      open: [],
      close: [],
      change: [draftBefore],
      front: "b",
    });
    const back = undone(now, carried.undo)!;
    expect(windowHoldingPane(back.next, "a2.z")!.window.id).toBe("a");
    expect(windowHoldingPane(back.next, "a2.z")!.pane.cell).toEqual(sent);
  });

  it("refuses once a window it touched has changed shape", () => {
    const start = twoWindows();
    const torn = tear(start, "a1", where)!;
    const moreTabs = join(torn.next, "b1", "w-new", 1)!;
    expect(undo(moreTabs.next, torn.undo)).toBe("changed");
  });

  it("leaves a window closed once one of its chats has been opened in another", () => {
    const start = twoWindows();
    const closed = closeWindow(start, "b")!;
    expect(undone(closed.next, closed.undo)).not.toBeNull();
    const elsewhere = openChat(closed.next, "a", "p", "a9");
    expect(undo(elsewhere, closed.undo)).toBe("elsewhere");
  });

  it("leaves a window moved by hand since where it is", () => {
    const start = twoWindows();
    const torn = tear(start, "a1", where)!;
    const a = windowById(torn.next, "a")!;
    const dragged = applyTransaction(torn.next, {
      ...torn.transaction,
      open: [],
      close: [],
      change: [{ ...a, frame: frame(50, 300) }],
      front: "a",
    });
    expect(windowById(undone(dragged, torn.undo)!.next, "a")!.frame).toEqual(frame(50, 300));
  });
});

describe("any move", () => {
  it("leaves no tab, pane or chat in two places, and its undo returns every window", () => {
    let checked = 0;
    for (let seed = 1; seed <= 400; seed++) {
      const start = randomArrangement(seed);
      const result = randomMove(start, seed * 7919);
      if (!result) continue;
      checked += 1;
      expect(problemsOf(result.next), `seed ${seed}`).toEqual([]);
      expect(applyTransaction(start, result.transaction)).toEqual(result.next);
      const back = undone(result.next, result.undo);
      expect(back, `seed ${seed}`).not.toBeNull();
      expect(settled(back!.next), `seed ${seed}`).toEqual(settled(start));
      expect(problemsOf(back!.next), `seed ${seed}`).toEqual([]);
    }
    expect(checked).toBeGreaterThan(200);
  });

  it("keeps every arrangement whole along a walk of moves, each one undoable", () => {
    const kinds = new Set<string>();
    for (let walk = 1; walk <= 40; walk++) {
      let current = randomArrangement(walk * 31);
      for (let step = 1; step <= 25; step++) {
        const seed = walk * 1000 + step;
        const result = randomMove(current, seed);
        if (!result) continue;
        kinds.add(result.next.memories.length > current.memories.length ? "gather" : "move");
        if (result.next.memories.length < current.memories.length) kinds.add("putBack");
        expect(problemsOf(result.next), `walk ${walk} step ${step}`).toEqual([]);
        const back = undone(result.next, result.undo);
        if (back) {
          expect(settled(back.next), `walk ${walk} step ${step}`).toEqual(settled(current));
        } else {
          // A chat carried to where it already was: only focus moved, nothing to undo.
          expect(shapes(result.next), `walk ${walk} step ${step}`).toEqual(shapes(current));
        }
        current = result.next;
      }
    }
    expect([...kinds].toSorted()).toEqual(["gather", "move", "putBack"]);
  });

  it("keeps every chat in one place along walks of moves, chats opened and undos off the stack", () => {
    let refused = 0;
    for (let walk = 1; walk <= 60; walk++) {
      const rng = random(walk);
      let current = randomArrangement(walk * 17);
      const stack: Array<Moved["undo"]> = [];
      const chats = new Set<string>();
      const note = (a: Arrangement) => {
        for (const w of a.windows) {
          for (const t of w.workspace.tabs) {
            for (const pane of panesOf(t)) {
              if (pane.cell && pane.cell.threadId !== "aski") chats.add(pane.cell.threadId);
            }
          }
        }
      };
      note(current);
      for (let step = 1; step <= 30; step++) {
        const act = rng.int(3);
        if (act === 0) {
          const result = randomMove(current, walk * 1000 + step);
          if (!result) continue;
          stack.push(result.undo);
          current = result.next;
        } else if (act === 1) {
          // A chat is opened where it isn't shown: one a closed window held, say.
          const thread = rng.pick([...chats]);
          if (holds(current, thread)) continue;
          current = openChat(current, rng.pick(current.windows).id, thread, `open-${step}`);
        } else {
          const entry = stack.pop();
          if (!entry) continue;
          const back = undone(current, entry);
          if (back) current = back.next;
          else refused += 1;
        }
        note(current);
        expect(problemsOf(current), `walk ${walk} step ${step}`).toEqual([]);
      }
    }
    expect(refused).toBeGreaterThan(0);
  });
});

describe("One-chat pop-out, merge, and bring-here", () => {
  const cellIds = { ...ids, pane: "p-new" };

  it("opens an inactive Cell in a new window and undoes cleanly", () => {
    const start = arrangement(window("main", frame(0), [tab("t1", "a")]));
    const result = openCellWindow(start, chat("b"), where, cellIds)!;
    expect(result).not.toBeNull();
    expect(problemsOf(result.next)).toEqual([]);
    expect(result.next.windows.map((w) => w.id)).toEqual(["w-new", "main"]);
    expect(holds(result.next, "a")).toBe(true);
    expect(holds(result.next, "b")).toBe(true);

    const back = undone(result.next, result.undo)!;
    expect(back).not.toBeNull();
    expect(shapes(back.next)).toEqual(shapes(start));
  });

  it("pops out the sole Cell of a One-chat window with a fallback Cell and undoes cleanly", () => {
    const start = arrangement(window("main", frame(0), [tab("t1", "a")]));
    // Refuses with no fallback, or when the fallback is already open.
    expect(openCellWindow(start, chat("a"), where, cellIds, null)).toBeNull();
    expect(openCellWindow(start, chat("a"), where, cellIds, chat("a"))).toBeNull();

    const result = openCellWindow(start, chat("a"), where, cellIds, chat("b"))!;
    expect(result).not.toBeNull();
    expect(problemsOf(result.next)).toEqual([]);
    expect(result.next.windows[0]!.id).toBe("w-new");
    expect(
      panesOf(windowById(result.next, "w-new")!.workspace.tabs[0]!).map((p) => p.cell),
    ).toEqual([chat("a")]);
    expect(panesOf(windowById(result.next, "main")!.workspace.tabs[0]!).map((p) => p.cell)).toEqual(
      [chat("b")],
    );

    const back = undone(result.next, result.undo)!;
    expect(back).not.toBeNull();
    expect(shapes(back.next)).toEqual(shapes(start));
  });

  it("merges a popped-out window into the main window, keeping its active chat in front, and undoes cleanly", () => {
    const start = arrangement(
      window("popped", frame(300), [tab("t2", "b")]),
      window("main", frame(0), [tab("t1", "a")]),
    );
    const withLead: Arrangement = { ...start, lead: "main" };
    const merged = mergeWindowInto(withLead, "popped", "main")!;
    expect(merged).not.toBeNull();
    expect(problemsOf(merged.next)).toEqual([]);
    expect(merged.next.windows.map((w) => w.id)).toEqual(["main"]);
    expect(windowById(merged.next, "main")!.workspace.activeTabId).toBe("t2");
    expect(tabIds(merged.next, "main")).toEqual(["t1", "t2"]);

    const back = undone(merged.next, merged.undo)!;
    expect(back).not.toBeNull();
    expect(shapes(back.next)).toEqual(shapes(withLead));
  });

  it("brings a Cell from another window into this one, closing an emptied window", () => {
    const start = arrangement(
      window("main", frame(0), [tab("t1", "a")]),
      window("popped", frame(300), [tab("t2", "b")]),
    );
    const brought = bringCellToWindow(start, chat("b"), "main", ids)!;
    expect(brought).not.toBeNull();
    expect(problemsOf(brought.next)).toEqual([]);
    expect(brought.next.windows.map((w) => w.id)).toEqual(["main"]);
    expect(windowById(brought.next, "main")!.workspace.activeTabId).toBe("t2");

    const back = undone(brought.next, brought.undo)!;
    expect(back).not.toBeNull();
    expect(shapes(back.next)).toEqual(shapes(start));
  });
});
