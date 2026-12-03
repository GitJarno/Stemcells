import {
  MOBILE_DEFAULT_STORED_LAYOUT,
  moveSidebarRowToken,
  resolveSidebarRowLayout,
  setSidebarRowLineKept,
  setSidebarRowTokenForm,
  type SidebarRowLayout,
  storedSidebarRowLayout,
  type StoredSidebarRowLayout,
  withoutSidebarRowItem,
} from "@t3tools/client-runtime/thread-row-layout";
import { describe, expect, it } from "vite-plus/test";

import { isDefaultRowLayout } from "./rowLayout";

/**
 * Contract: a home card draws ours while the phone's "Thread rows" are as T3 ships them, and T3's
 * lines once the person arranges them (`home/RowCell.tsx`). If this fails after a sync, either
 * every card draws T3's lines or the setting does nothing on the home: read the layout the way
 * upstream's list (`useThreadRowLayout`) and its settings screen now resolve and save it.
 */
const listed = (stored: StoredSidebarRowLayout) =>
  withoutSidebarRowItem(resolveSidebarRowLayout(stored, MOBILE_DEFAULT_STORED_LAYOUT), "terminals");

/** What the settings screen saves after `change`. */
const saved = (change: (layout: SidebarRowLayout) => SidebarRowLayout) =>
  storedSidebarRowLayout(
    change(resolveSidebarRowLayout({}, MOBILE_DEFAULT_STORED_LAYOUT)),
    MOBILE_DEFAULT_STORED_LAYOUT,
  );

describe("a home card under the Thread rows setting", () => {
  it("draws ours while nothing is arranged, or once it's reset", () => {
    expect(isDefaultRowLayout(listed({}))).toBe(true);
    expect(isDefaultRowLayout(listed(saved((layout) => layout)))).toBe(true);
  });

  it.each([
    [
      "an item moved",
      (layout: SidebarRowLayout) => moveSidebarRowToken(layout, "projectName", "top", 1),
    ],
    [
      "the title on one line",
      (layout: SidebarRowLayout) => setSidebarRowTokenForm(layout, "title", "truncate"),
    ],
    [
      "each row its own height",
      (layout: SidebarRowLayout) =>
        setSidebarRowLineKept(setSidebarRowLineKept(layout, "middle", false), "bottom", false),
    ],
  ])("draws T3's lines once it's arranged: %s", (_, change) => {
    expect(isDefaultRowLayout(listed(saved(change)))).toBe(false);
  });
});
