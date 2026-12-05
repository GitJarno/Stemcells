import * as ThreadUndo from "@t3tools/client-runtime/state/thread-undo";
import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import {
  dismissThreadUndoNotice,
  showThreadUndoNotice,
} from "../../../features/home/thread-undo-notice";
import { did, letGo } from "../../line/takeBack";
import { ThreadUndoNotice } from "./ThreadUndoNotice";

type Children = { readonly children?: ReactNode };

// T3's slot drawn for real, on a phone at rest; only what needs the native app stands in.
vi.mock("react-native", () => ({
  Platform: { OS: "ios" },
  StyleSheet: { absoluteFill: {} },
  View: ({ children }: Children) => <div>{children}</div>,
}));
vi.mock("react-native-keyboard-controller", () => ({
  useKeyboardState: (select: (state: { height: number }) => number) => select({ height: 0 }),
}));
vi.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
vi.mock("../../../features/settings/appearance/AppearancePreferencesProvider", () => ({
  useAndroidFloatingTabs: () => false,
}));
vi.mock("../../../native/native-layout-metrics", () => ({
  useDeviceType: () => "phone",
  useDuoBottomBarInset: () => undefined,
  useNativeLayoutMetrics: () => null,
  useNativeColumnLayoutMetrics: () => null,
}));
vi.mock("../../../features/layout/workspace/WorkspaceTabsContext", () => ({
  useWorkspaceTabControls: () => null,
  useWorkspaceTabsSelector: () => undefined,
}));
vi.mock("../../../components/ui/Toast", () => ({
  Toast: (props: { readonly message: string }) => <p>{props.message}</p>,
}));
vi.mock("../../../features/home/HostPressurePill", () => ({
  HostPressurePill: () => <p>Machine load</p>,
}));

const PILL = "Machine load";

function slot() {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  const host = document.createElement("div");
  const root = createRoot(host);
  act(() =>
    root.render(
      <ThreadUndoNotice
        visible
        onOpenThread={() => undefined}
        onClearanceChange={() => undefined}
      />,
    ),
  );
  return { host, [Symbol.dispose]: () => act(() => root.unmount()) };
}

const notice = (action: "Settled" | "Snoozed" | "Unpinned") =>
  act(() =>
    showThreadUndoNotice({
      action,
      claim: ThreadUndo.begin(action, "env:cell"),
      undo: async () => undefined,
    }),
  );

afterEach(() => {
  act(() => {
    dismissThreadUndoNotice();
    letGo();
  });
});

// The slot at the home's foot: T3 draws its machine-load pill there while it offers no undo.
describe("T3's bottom slot on the phone's home", () => {
  it("shows the machine-load pill, and keeps it through a Sleep or a Snooze, which keep no undo", () => {
    using home = slot();
    expect(home.host.textContent).toBe(PILL);
    notice("Settled");
    expect(home.host.textContent).toBe(PILL);
    notice("Snoozed");
    expect(home.host.textContent).toBe(PILL);
  });

  it("shows an undo T3 offers in the pill's place", () => {
    using home = slot();
    notice("Unpinned");
    expect(home.host.textContent).toBe("Unpinned thread");
  });

  it("gives way to the home's own undo line, which stands in the same place", () => {
    using home = slot();
    act(() => did({ key: "disk", words: "Hid the disk notice", takeBack: () => undefined }));
    expect(home.host.textContent).toBe("");
  });
});
