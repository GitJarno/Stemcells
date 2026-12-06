import { describe, expect, it } from "vite-plus/test";

import { ASKI_TAB_ID, seatAski } from "./askiTab";
import {
  activateTab,
  activeTab,
  EMPTY_WORKSPACE,
  focusedPane,
  openTab,
  panesOf,
  setCell,
  showRoute,
  splitRight,
  type CellRef,
  type NewIds,
  type Workspace,
} from "./layout";
import { focusedAlone, showInFront } from "./oneChat";

let counter = 0;
function ids(): NewIds {
  counter += 1;
  return {
    tab: `tab-${counter}`,
    row: `row-${counter}`,
    column: `column-${counter}`,
    pane: `pane-${counter}`,
  };
}

const thread = (threadId: string): CellRef => ({
  environmentId: "env",
  threadId,
  draftId: null,
});

const panesIn = (workspace: Workspace) => workspace.tabs.flatMap(panesOf);

// Opening a chat in One chat goes through upstream's route and `showRoute`, with this lander.
const open = (workspace: Workspace, threadId: string, visited: ReadonlyArray<string> = []) =>
  showRoute(workspace, thread(threadId), ids(), showInFront(visited));

describe("One chat", () => {
  it("shows a chat in place of the one in front, and never adds a tab or a pane", () => {
    const one = openTab(EMPTY_WORKSPACE, ids(), thread("a"));
    const after = open(open(open(one, "b"), "c"), "d");
    expect(after.tabs).toHaveLength(1);
    expect(panesIn(after)).toHaveLength(1);
    expect(focusedPane(after)?.cell?.threadId).toBe("d");
  });

  it("turns to a chat a pane already shows, as Panes left it", () => {
    const panes = openTab(openTab(EMPTY_WORKSPACE, ids(), thread("a")), ids(), thread("b"));
    const back = open(panes, "a");
    expect(back.tabs).toHaveLength(2);
    expect(activeTab(back)?.id).toBe(panes.tabs[0]!.id);
    expect(focusedPane(back)?.cell?.threadId).toBe("a");
  });

  it("never puts a Cell in Aski's place", () => {
    const seated = seatAski(openTab(EMPTY_WORKSPACE, ids(), thread("a")), thread("aski"), ids());
    const onAski = activateTab(seated, ASKI_TAB_ID);
    const after = open(onAski, "b");
    expect(after.tabs).toHaveLength(2);
    expect(activeTab(after)?.id).not.toBe(ASKI_TAB_ID);
    expect(focusedPane(after)?.cell?.threadId).toBe("b");
    const aski = after.tabs.find((tab) => tab.id === ASKI_TAB_ID)!;
    expect(panesOf(aski)[0]?.cell?.threadId).toBe("aski");
  });

  it("shows a tab Panes split as its focused pane alone, keeping the split for Panes", () => {
    const split = splitRight(openTab(EMPTY_WORKSPACE, ids(), thread("a")), ids(), 1200);
    const withB = setCell(split, focusedPane(split)!.id, thread("b"));
    const tab = activeTab(withB)!;
    expect(panesOf(tab)).toHaveLength(2);
    const shown = focusedAlone(tab);
    expect(panesOf(shown).map((pane) => pane.cell?.threadId)).toEqual(["b"]);
    expect(panesOf(tab)).toHaveLength(2);
  });

  it("with Aski in front, gives the chat to the Cells' tab last turned to", () => {
    const two = openTab(openTab(EMPTY_WORKSPACE, ids(), thread("a")), ids(), thread("b"));
    const [first, second] = two.tabs;
    const onAski = activateTab(seatAski(two, thread("aski"), ids()), ASKI_TAB_ID);
    const after = open(onAski, "c", [ASKI_TAB_ID, second!.id, first!.id]);
    expect(activeTab(after)?.id).toBe(second!.id);
    expect(focusedPane(after)?.cell?.threadId).toBe("c");
    const kept = after.tabs.find((tab) => tab.id === first!.id)!;
    expect(panesOf(kept)[0]?.cell?.threadId).toBe("a");
  });

  it("opens a tab when Aski's is the only one", () => {
    const onlyAski = seatAski(EMPTY_WORKSPACE, thread("aski"), ids());
    const after = open(onlyAski, "a");
    expect(after.tabs).toHaveLength(2);
    expect(focusedPane(after)?.cell?.threadId).toBe("a");
  });
});
