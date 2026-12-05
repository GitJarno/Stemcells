import { act, use, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import { ChatHeaderContext } from "../../chat/header";

// A new chat is drawn from its first message, queued, before the server has its shell.
const SENT = "chat-sent";
vi.mock("../cells", () => ({
  useThreadShellsSelected: <A,>(select: (threads: ReadonlyArray<unknown>) => A) => select([]),
  useChatShell: (threadId: string) => (threadId === SENT ? { id: SENT } : undefined),
}));
vi.mock("../../aski/useAskiChat", () => ({ useIsAskiChat: () => false }));
vi.mock("../../cell/kit", () => ({ cellNameOf: (threadId: string) => `Cell of ${threadId}` }));
vi.mock("../../../features/threads/ThreadHeader", () => ({
  ThreadHeader: (props: { readonly title: string }) => {
    const chat = use(ChatHeaderContext);
    return <i data-title={props.title} data-titled={String(chat?.titled)} />;
  },
}));

// The chat's bar, with what it stands on stubbed: only the options it hands the native bar count.
const options: Array<{ readonly headerTitle?: unknown }> = [];
vi.mock("react-native", () => ({ View: () => null }));
vi.mock("@react-navigation/native", () => ({ useIsFocused: () => true }));
vi.mock("../../../components/ui/AppBar", () => ({ AppBar: () => null }));
vi.mock("../../../components/ui/nativeHeaderMenu.ios", () => ({
  createNativeHeaderMenu: () => null,
}));
vi.mock("../../../components/ui/Toolbar", () => ({
  Toolbar: { Custom: (props: { readonly children: ReactNode }) => props.children },
}));
vi.mock("../../../features/layout/adaptive-workspace-context", () => ({
  useAdaptiveWorkspaceLayout: () => ({ layout: { variant: "compact" } }),
  useWorkspacePaneState: () => ({ panes: { primarySidebarVisible: false } }),
}));
vi.mock("../../../features/layout/workspace/useWorkspaceCompose", () => ({
  useWorkspaceCompose: () => null,
}));
vi.mock("../../../native/native-layout-metrics", () => ({
  useDeviceType: () => "phone",
  useNativeColumnLayoutMetrics: () => null,
}));
vi.mock("../../../native/StackHeader", () => ({
  NativeStackScreenOptions: (props: { readonly options: { readonly headerTitle?: unknown } }) => {
    options.push(props.options);
    return null;
  },
}));
vi.mock("../../chat/CellTitle", () => ({ CellTitle: () => null }));
vi.mock("../../chat/code", () => ({ codeMenu: () => null }));
vi.mock("../../chat/settled", () => ({ measureSettled: () => () => {} }));
vi.mock("../../edge/headerEdge", () => ({ NO_HEADER_BAND: {} }));
vi.mock("../../limits/PlanRing", () => ({ PlanRing: () => null }));
vi.mock("../limits", () => ({ useHasLimits: () => false }));

const { ThreadHeader } = await import("./ThreadHeader");
const { AppBar } = await import("./AppBar");

type HeaderProps = Parameters<typeof ThreadHeader>[0];

const header = (threadId: string, draft: boolean) =>
  ({
    title: "Add a dark mode toggle",
    subtitle: "Website · Mac",
    draft,
    gitControls: { threadId, environmentId: "env" },
  }) as unknown as HeaderProps;

function draw(node: ReactNode) {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  act(() => root.render(node));
  return { host, root };
}

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  options.length = 0;
});
afterEach(() => {
  document.body.replaceChildren();
});

describe("a new chat's header", () => {
  it("is its Cell's from the chat's first frame, while the chat is drawn from its queued message", () => {
    const { host } = draw(<ThreadHeader {...header(SENT, false)} />);
    const bar = host.querySelector("i");
    expect(bar?.getAttribute("data-titled")).toBe("true");
    expect(bar?.getAttribute("data-title")).toBe(`Cell of ${SENT}`);
  });

  it("is upstream's while nothing of the chat is known", () => {
    const { host } = draw(<ThreadHeader {...header("chat-unknown", false)} />);
    const bar = host.querySelector("i");
    expect(bar?.getAttribute("data-titled")).toBe("false");
    expect(bar?.getAttribute("data-title")).toBe("Add a dark mode toggle");
  });

  it("keeps one title view from the draft to the chat it becomes, so the handover swaps no view", () => {
    const barProps = { title: "", onBackToList: () => {} } as Parameters<typeof AppBar>[0];
    const bar = (chat: { readonly titled: boolean; readonly draft: boolean }) => (
      <ChatHeaderContext value={{ threadId: SENT, ...chat }}>
        <AppBar {...barProps} />
      </ChatHeaderContext>
    );
    const { root } = draw(bar({ titled: false, draft: true }));
    act(() => root.render(bar({ titled: true, draft: false })));
    expect(options.length).toBeGreaterThan(1);
    for (const each of options) expect(typeof each.headerTitle).toBe("function");
  });
});
