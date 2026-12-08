import { describe, expect, it } from "vite-plus/test";

import { nextWarmSlot } from "./tabPrewarm";

describe("nextWarmSlot", () => {
  const slots = ["first", "second", "third", "settings"] as const;

  it("warms secondary tabs serially in priority order while skipping the active tab", () => {
    const mounted = new Set<string>(["first"]);
    const warmed = new Set<string>();

    const firstNext = nextWarmSlot({
      availableSlots: slots,
      activeSlot: "first",
      mountedSlots: mounted,
      warmedSlots: warmed,
    });
    expect(firstNext).toBe("second");

    warmed.add("second");
    mounted.add("second");
    const secondNext = nextWarmSlot({
      availableSlots: slots,
      activeSlot: "first",
      mountedSlots: mounted,
      warmedSlots: warmed,
    });
    expect(secondNext).toBe("third");

    warmed.add("third");
    mounted.add("third");
    const thirdNext = nextWarmSlot({
      availableSlots: slots,
      activeSlot: "first",
      mountedSlots: mounted,
      warmedSlots: warmed,
    });
    expect(thirdNext).toBe("settings");

    warmed.add("settings");
    mounted.add("settings");
    expect(
      nextWarmSlot({
        availableSlots: slots,
        activeSlot: "first",
        mountedSlots: mounted,
        warmedSlots: warmed,
      }),
    ).toBeNull();
  });

  it("skips unavailable slots and includes first when launched on another tab", () => {
    expect(
      nextWarmSlot({
        availableSlots: ["first", "settings"],
        activeSlot: "settings",
        mountedSlots: new Set(["settings"]),
        warmedSlots: new Set(),
      }),
    ).toBe("first");
  });

  it("never re-selects a slot already admitted for warming", () => {
    expect(
      nextWarmSlot({
        availableSlots: slots,
        activeSlot: "first",
        mountedSlots: new Set(["first"]),
        warmedSlots: new Set(["second"]),
      }),
    ).toBe("third");
  });
});
