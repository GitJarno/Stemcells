import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { pondTakes, pondTakesWith } from "./pond";

afterEach(() => {
  pondTakesWith(null);
  vi.useRealTimers();
});

describe("a send in the pond", () => {
  it("waits on nothing with no pond in sight", async () => {
    await expect(pondTakes("fix it")).resolves.toBeUndefined();
  });

  it("waits for the pond to take the words", async () => {
    const taken: string[] = [];
    pondTakesWith(async (words) => {
      taken.push(words);
    });
    await pondTakes("fix the login bug");
    expect(taken).toEqual(["fix the login bug"]);
  });

  it("never holds a send on a pond that doesn't answer", async () => {
    vi.useFakeTimers();
    pondTakesWith(() => new Promise(() => {}));
    const done = pondTakes("fix it");
    await vi.advanceTimersByTimeAsync(2000);
    await expect(done).resolves.toBeUndefined();
  });
});
