import { describe, expect, it } from "vite-plus/test";

import {
  holdLaunchSplashForHomeRows,
  settleLaunchSplashHomeRows,
} from "../upstream/substitutes/home-launch-splash";
import { opening } from "./state";

describe("the first screen's rows", () => {
  it("hold the opening even when the launch screen went before the home was drawn", () => {
    // Upstream lets its launch screen go once preferences and the cached Cells are read, which
    // can be before navigation draws the home: its own wait for the rows ends there.
    settleLaunchSplashHomeRows();
    const release = holdLaunchSplashForHomeRows();
    expect(opening.complete()).toBe(false);
    // The list has laid out its rows.
    settleLaunchSplashHomeRows();
    expect(opening.complete()).toBe(true);
    release();
    expect(opening.complete()).toBe(true);
  });
});
