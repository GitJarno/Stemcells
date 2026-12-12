import { act, type ReactNode, useLayoutEffect } from "react";
import { createRoot } from "react-dom/client";
import type { SharedValue } from "react-native-reanimated";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { HomeStageContext, StagePageContext } from "../../home/state";

vi.mock("../../../features/threads/use-thread-list-v2-shelf-preferences", () => ({
  useThreadListV2ShelfPreferences: () => ({
    loaded: true,
    workingShelfEnabled: false,
    workingShelfExpanded: false,
    settledShelfExpanded: false,
    snoozedShelfExpanded: false,
    toggleWorkingShelf: () => undefined,
    toggleSettledShelf: () => undefined,
    toggleSnoozedShelf: () => undefined,
  }),
}));

const { useThreadListV2ShelfPreferences } = await import("./use-thread-list-v2-shelf-preferences");

let latest: ReturnType<typeof useThreadListV2ShelfPreferences> | null = null;
const lift = { get: () => 0, set: () => undefined } as unknown as SharedValue<number>;

function Probe() {
  const preferences = useThreadListV2ShelfPreferences();
  useLayoutEffect(() => {
    latest = preferences;
  }, [preferences]);
  return null;
}

function renderInStage(stage: string, active: boolean) {
  return (
    <HomeStageContext value={stage}>
      <StagePageContext value={{ active, inset: 0, lift }}>
        <Probe />
      </StagePageContext>
    </HomeStageContext>
  );
}

let host: HTMLDivElement;
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  vi.useFakeTimers();
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  latest = null;
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
});

function show(node: ReactNode) {
  act(() => root.render(node));
}

describe("home stage shelf preferences", () => {
  it("keeps the settled shelf closed while Settled is mounted inactive behind Active", () => {
    show(renderInStage("asleep", false));
    expect(latest?.settledShelfExpanded).toBe(false);
  });

  it("opens the settled shelf when Settled becomes active and collapses it after the fade-out", () => {
    show(renderInStage("asleep", false));
    expect(latest?.settledShelfExpanded).toBe(false);

    show(renderInStage("asleep", true));
    expect(latest?.settledShelfExpanded).toBe(true);

    show(renderInStage("asleep", false));
    // Still expanded during the 200 ms stage crossfade so rows do not flash away mid-transition.
    expect(latest?.settledShelfExpanded).toBe(true);

    act(() => {
      vi.advanceTimersByTime(250);
    });
    expect(latest?.settledShelfExpanded).toBe(false);
  });

  it("cancels the collapse when returning to Settled before the fade-out finishes", () => {
    show(renderInStage("asleep", true));
    show(renderInStage("asleep", false));
    act(() => {
      vi.advanceTimersByTime(100);
    });
    show(renderInStage("asleep", true));
    act(() => {
      vi.advanceTimersByTime(250);
    });
    expect(latest?.settledShelfExpanded).toBe(true);
  });
});
