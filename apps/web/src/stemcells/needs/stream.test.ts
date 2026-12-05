import { describe, expect, it } from "vite-plus/test";

import { keptNeeds, readEvents } from "./stream";

describe("the needs stream, read as it arrives", () => {
  it("takes whole events and keeps a torn one for the next chunk", () => {
    const first = readEvents('data: {"needs":[]}\n\n: beat\n\ndata: {"nee');
    expect(first.lists).toEqual([{ needs: [] }]);
    const second = readEvents(`${first.rest}ds":[{"key":"a"}]}\n\n`);
    expect(second.lists).toEqual([{ needs: [{ key: "a" }] }]);
    expect(second.rest).toBe("");
  });

  it("skips what isn't a list rather than stop", () => {
    expect(readEvents("data: not json\n\ndata: {}\n\n").lists).toEqual([]);
  });
});

describe("the needs list kept between loads", () => {
  const storage = (value: string | null) => ({ getItem: () => value });

  it("stands for the first screen, not live, until the server's list comes", () => {
    const kept = keptNeeds(storage('{"needs":[],"cells":[{"threadId":"t1","stage":"working"}]}'));
    expect(kept.live).toBe(false);
    expect(kept.cells).toEqual([{ threadId: "t1", stage: "working" }]);
  });

  it("is nothing known with none kept, or a torn one", () => {
    expect(keptNeeds(storage(null)).cells).toBeNull();
    expect(keptNeeds(storage("{torn")).cells).toBeNull();
    expect(keptNeeds(undefined).cells).toBeNull();
  });
});
