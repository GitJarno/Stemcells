import { describe, expect, it } from "vite-plus/test";

import { publishColumnLine, readColumnLine } from "./columnLine";

describe("columnLine", () => {
  it("publishes the open stage's ordered Cells and keeps the same reference when unchanged", () => {
    publishColumnLine("awake", [
      { environmentId: "env", threadId: "a" },
      { environmentId: "env", threadId: "b" },
    ]);
    const first = readColumnLine();
    expect(first).toEqual({
      stage: "awake",
      cells: [
        { environmentId: "env", threadId: "a" },
        { environmentId: "env", threadId: "b" },
      ],
    });

    publishColumnLine("awake", [
      { environmentId: "env", threadId: "a" },
      { environmentId: "env", threadId: "b" },
    ]);
    expect(readColumnLine()).toBe(first);

    publishColumnLine("needs", [{ environmentId: "env", threadId: "a" }]);
    expect(readColumnLine()).not.toBe(first);
    expect(readColumnLine().stage).toBe("needs");
  });
});
