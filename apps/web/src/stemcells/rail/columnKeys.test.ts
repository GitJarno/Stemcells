import { describe, expect, it } from "vite-plus/test";

import { actOn, stepFrom, turnFrom, type ColumnKeyFacts } from "./columnKeys";

const cell = (threadId: string) => ({ environmentId: "env", threadId });

const facts = (stage: ColumnKeyFacts["stage"], ...ids: string[]): ColumnKeyFacts => ({
  stage,
  rows: { needs: [], awake: [], asleep: [], [stage]: ids.map(cell) },
});

describe("the column's keys", () => {
  it("step through the open stage's list and stop at its ends", () => {
    const rows = ["a", "b", "c"];
    expect(stepFrom(rows, "b", 1)).toBe("c");
    expect(stepFrom(rows, "b", -1)).toBe("a");
    expect(stepFrom(rows, "c", 1)).toBeNull();
    expect(stepFrom(rows, "a", -1)).toBeNull();
  });

  it("enter the list from outside it: down at its first, up at its last", () => {
    expect(stepFrom(["a", "b"], "elsewhere", 1)).toBe("a");
    expect(stepFrom(["a", "b"], null, -1)).toBe("b");
    expect(stepFrom([], null, 1)).toBeNull();
  });

  it("turn the stages in the line's order, none past either end", () => {
    expect(turnFrom("awake", 1)).toBe("asleep");
    expect(turnFrom("awake", -1)).toBe("needs");
    expect(turnFrom("asleep", 1)).toBeNull();
    expect(turnFrom("needs", -1)).toBeNull();
  });

  it("open only a row the open stage lists, and never the chat already in front", () => {
    const awake = facts("awake", "a", "b");
    expect(actOn({ kind: "step", step: 1 }, awake, "a")).toEqual({ kind: "open", cell: cell("b") });
    expect(actOn({ kind: "jump", index: 1 }, awake, null)).toEqual({
      kind: "open",
      cell: cell("b"),
    });
    expect(actOn({ kind: "jump", index: 2 }, awake, null)).toBeNull();
    expect(actOn({ kind: "jump", index: 0 }, awake, "a")).toBeNull();
    // Input's queue is its own: a Cell in Awake isn't a step in it.
    expect(actOn({ kind: "step", step: 1 }, facts("needs"), "a")).toBeNull();
    expect(actOn({ kind: "turn", step: 1 }, awake, "a")).toEqual({
      kind: "turn",
      stage: "asleep",
    });
  });
});
