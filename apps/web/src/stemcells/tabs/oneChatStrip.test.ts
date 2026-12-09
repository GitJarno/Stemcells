import { describe, expect, it } from "vite-plus/test";

import { ASKI_TAB_ID } from "./askiTab";
import type { CellRef } from "./layout";
import {
  cellPageId,
  neighborCellsOf,
  nextCellAfterSettle,
  oneChatPageStrip,
  oneChatPaneId,
  oneChatTabOf,
  parseCellPageId,
} from "./oneChatStrip";

const cell = (threadId: string, environmentId = "env"): CellRef => ({
  environmentId,
  threadId,
  draftId: null,
});

const lineCell = (threadId: string, environmentId = "env") => ({ environmentId, threadId });

describe("cellPageId / parseCellPageId", () => {
  it("round-trips environment and thread ids, including colons", () => {
    const id = cellPageId({ environmentId: "env:local", threadId: "thread:42" });
    expect(parseCellPageId(id)).toEqual({ environmentId: "env:local", threadId: "thread:42" });
  });

  it("returns null for non-cell ids such as Aski", () => {
    expect(parseCellPageId(ASKI_TAB_ID)).toBeNull();
    expect(parseCellPageId("cell:missing-slash")).toBeNull();
  });
});

describe("oneChatPageStrip", () => {
  it("orders the open stage's chats on the strip and marks the front chat active", () => {
    const strip = oneChatPageStrip({
      askiId: null,
      activeIsAski: false,
      frontCell: cell("b"),
      lineCells: [lineCell("a"), lineCell("b"), lineCell("c")],
      fallbackTabId: "tab-1",
    });
    expect(strip.pageIds).toEqual([
      cellPageId(cell("a")),
      cellPageId(cell("b")),
      cellPageId(cell("c")),
    ]);
    expect(strip.activePageId).toBe(cellPageId(cell("b")));
  });

  it("places Aski first when enabled and lets Aski be active", () => {
    const strip = oneChatPageStrip({
      askiId: ASKI_TAB_ID,
      activeIsAski: true,
      frontCell: cell("a"),
      lineCells: [lineCell("a"), lineCell("b")],
      fallbackTabId: "tab-1",
    });
    expect(strip.pageIds).toEqual([ASKI_TAB_ID, cellPageId(cell("a")), cellPageId(cell("b"))]);
    expect(strip.activePageId).toBe(ASKI_TAB_ID);
  });

  it("places an active chat outside the open stage right before the stage's list", () => {
    const draft: CellRef = { environmentId: "env", threadId: "draft-thread", draftId: "draft-1" };
    const strip = oneChatPageStrip({
      askiId: ASKI_TAB_ID,
      activeIsAski: false,
      frontCell: draft,
      lineCells: [lineCell("a"), lineCell("b")],
      fallbackTabId: "tab-1",
    });
    expect(strip.pageIds).toEqual([
      ASKI_TAB_ID,
      cellPageId(draft),
      cellPageId(cell("a")),
      cellPageId(cell("b")),
    ]);
    expect(strip.activePageId).toBe(cellPageId(draft));
    expect(strip.cellsByPageId.get(cellPageId(draft))).toBe(draft);
  });

  it("preserves draftId when the active chat shares threadId with a stage Cell", () => {
    const draft: CellRef = { environmentId: "env", threadId: "a", draftId: "draft-1" };
    const strip = oneChatPageStrip({
      askiId: null,
      activeIsAski: false,
      frontCell: draft,
      lineCells: [lineCell("a"), lineCell("b")],
      fallbackTabId: "tab-1",
    });
    expect(strip.pageIds).toEqual([cellPageId(cell("a")), cellPageId(cell("b"))]);
    expect(strip.cellsByPageId.get(cellPageId(cell("a")))).toBe(draft);
  });
});

describe("oneChatTabOf", () => {
  it("returns deterministic ids and reuses the same Tab reference across renders", () => {
    const id = cellPageId(cell("alpha"));
    const first = oneChatTabOf(id, cell("alpha"));
    const second = oneChatTabOf(id, cell("alpha"));
    expect(first).toBe(second);
    expect(first.focusedPaneId).toBe(oneChatPaneId(id));
  });
});

describe("neighborCellsOf", () => {
  it("returns server neighbors in priority order (+1, -1, +2, -2) and skips drafts and Aski", () => {
    const draft: CellRef = { environmentId: "env", threadId: "draft-1", draftId: "d1" };
    const strip = oneChatPageStrip({
      askiId: ASKI_TAB_ID,
      activeIsAski: false,
      frontCell: cell("b"),
      lineCells: [lineCell("a"), lineCell("b"), lineCell("c"), lineCell("d"), lineCell("e")],
      fallbackTabId: null,
    });
    const cells = new Map(strip.cellsByPageId);
    cells.set(cellPageId(cell("c")), draft);
    expect(
      neighborCellsOf(strip.pageIds, cellPageId(cell("b")), cells).map((each) => each.threadId),
    ).toEqual(["a", "d"]);
  });
});

describe("nextCellAfterSettle", () => {
  const rows = [lineCell("a"), lineCell("b"), lineCell("c")];

  it("advances to the next Cell in the list", () => {
    expect(nextCellAfterSettle(rows, lineCell("a"))).toEqual(lineCell("b"));
    expect(nextCellAfterSettle(rows, lineCell("b"))).toEqual(lineCell("c"));
  });

  it("steps back to the previous Cell when settling the last one", () => {
    expect(nextCellAfterSettle(rows, lineCell("c"))).toEqual(lineCell("b"));
  });

  it("returns null when settling the only Cell in the list", () => {
    expect(nextCellAfterSettle([lineCell("a")], lineCell("a"))).toBeNull();
  });

  it("falls back to the first Cell in the list when settling one outside the open stage", () => {
    expect(nextCellAfterSettle(rows, lineCell("elsewhere"))).toEqual(lineCell("a"));
  });
});
