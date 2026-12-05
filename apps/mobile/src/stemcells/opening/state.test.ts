import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { firstLaunchWaits } from "./firstLaunch";
import { createOpening, type Rect } from "./state";

const at = (rect: Rect | null) => ({ measure: async () => rect });
const window = { width: 400, height: 800 };

describe("the opening's word", () => {
  it("stands while anything holds it, and a release counts once", () => {
    const opening = createOpening();
    const rows = opening.hold("rows");
    const cells = opening.hold("cells");
    rows();
    rows();
    expect(opening.complete()).toBe(false);
    cells();
    expect(opening.complete()).toBe(true);
  });

  it("is held by nothing once it has flown", () => {
    const opening = createOpening();
    opening.fly();
    opening.hold("late");
    expect(opening.complete()).toBe(true);
    expect(opening.phase()).toBe("flying");
  });

  it("lands on the first wordmark shown in the window", async () => {
    const opening = createOpening();
    opening.land(at(null));
    opening.land(at({ x: -200, y: 10, width: 80, height: 15 }));
    opening.land(at({ x: 16, y: 60, width: 80, height: 15 }));
    expect(await opening.target(window)).toEqual({ x: 16, y: 60, width: 80, height: 15 });
  });

  it("fades with no wordmark to land on", async () => {
    const opening = createOpening();
    const gone = opening.land(at({ x: 16, y: 60, width: 80, height: 15 }));
    gone();
    expect(await opening.target(window)).toBeNull();
  });
});

describe("what the opening waits on", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("lets a hold with a limit go by then, counted from the word's first frame", () => {
    vi.useFakeTimers();
    const opening = createOpening();
    vi.advanceTimersByTime(300);
    opening.shown();
    vi.advanceTimersByTime(500);
    opening.hold("shells", 800);
    vi.advanceTimersByTime(299);
    expect(opening.complete()).toBe(false);
    vi.advanceTimersByTime(1);
    expect(opening.complete()).toBe(true);
    expect(opening.marks().map(([name]) => name)).toEqual(["shown", "+shells", "-shells"]);
  });

  it("waits on the network only on a first launch, with nothing kept", () => {
    const kept = { hasConnectingEnvironment: true, hasLoadedShellSnapshot: true };
    expect(firstLaunchWaits(kept)).toBe(false);
    expect(firstLaunchWaits({ ...kept, hasLoadedShellSnapshot: false })).toBe(true);
    expect(
      firstLaunchWaits({ hasConnectingEnvironment: false, hasLoadedShellSnapshot: false }),
    ).toBe(false);
  });
});
