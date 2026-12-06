import * as NodeModule from "node:module";
import type { ReactNode } from "react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";

const { harness, stub } = vi.hoisted(() => ({
  harness: {
    appBars: [] as Array<{ backInSplitView?: { onPress?: () => void } }>,
    dispatch: (_action: unknown) => {},
    getState: (): unknown => undefined,
  },
  stub: () => null,
}));

vi.mock("react-native", () => ({
  Platform: { OS: "ios" },
  View: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
}));
vi.mock("react-native-svg", () => ({
  default: stub,
  Defs: stub,
  LinearGradient: stub,
  Rect: stub,
  Stop: stub,
}));
vi.mock("@react-navigation/native", async () => {
  const { createRequire } = await import("node:module");
  const requireNavigation = createRequire(
    createRequire(import.meta.url).resolve("@react-navigation/native/package.json"),
  );
  return {
    StackActions: requireNavigation("@react-navigation/routers").StackActions,
    useNavigation: () => ({
      canGoBack: () => true,
      goBack: () => {},
      dispatch: harness.dispatch,
      getState: harness.getState,
    }),
    usePreventRemove: () => {},
  };
});
vi.mock("@effect/atom-react", () => ({ useAtomValue: () => ({ _tag: "Initial" }) }));
vi.mock("@t3tools/client-runtime/state/filesystem", () => ({
  resolveFilesystemReadAccess: () => ({ canReadFiles: true, isPending: false, error: null }),
}));
vi.mock("../../state/session", () => ({
  environmentSession: { sessionStateAtom: () => "session" },
}));
vi.mock("../../state/query", () => ({
  useEnvironmentQuery: (atom: unknown) =>
    atom === "metadata"
      ? { data: { kind: "file" }, error: null, isSuccess: true, failure: null }
      : { data: null, error: null, isSuccess: false, failure: null, refresh: async () => {} },
}));
vi.mock("../../state/presentation", () => ({
  useEnvironmentPresentation: () => ({ isReady: true, presentation: null }),
}));
vi.mock("../../state/projects", () => ({
  projectEnvironment: { fileMetadata: () => "metadata", readFile: () => "read" },
}));
vi.mock("../../state/use-thread-selection", () => ({
  useThreadSelection: () => ({
    selectedThread: { environmentId: "env" },
    selectedThreadProject: { title: "App", workspaceRoot: "/repo" },
  }),
}));
vi.mock("../../state/use-selected-thread-worktree", () => ({
  useSelectedThreadWorktree: () => ({ selectedThreadCwd: "/repo" }),
}));
vi.mock("../../state/assets", () => ({ useFreshAssetUrl: () => ({ _tag: "Initial" }) }));
vi.mock("../../state/mediaActions", () => ({ useMediaActions: () => ({ actions: [] }) }));
vi.mock("../../features/layout/AdaptiveWorkspaceLayout", () => ({
  Inspector: stub,
  useAdaptiveWorkspaceLayout: () => ({ toggleAuxiliaryPane: () => {} }),
  useWorkspacePaneState: () => ({
    fileInspector: { supported: true },
    panes: { auxiliaryPaneVisible: true },
  }),
}));
vi.mock("../../features/settings/appearance/AppearancePreferencesProvider", () => ({
  useAppearancePreferences: () => ({
    appearance: { codeWordBreak: false },
    setCodeWordBreak: () => {},
    themeAppearance: "dark",
  }),
}));
vi.mock("../../features/threads/ThreadRouteScreen", () => ({ ThreadRouteScreen: stub }));
vi.mock("../../features/files/workspaceFileAssetUrl", () => ({
  useWorkspaceFileAssetUrlState: () => ({
    _tag: "Initial",
    resource: null,
    refresh: async () => null,
  }),
}));
vi.mock("../../features/files/useFullFileText", () => ({
  MOBILE_FULL_FILE_MAX_BYTES: 1,
  useFullFileText: () => null,
}));
vi.mock("../../features/files/useFileTreeEntries", () => ({
  useFileTreeEntries: () => ({ refresh: () => {} }),
}));
// Upstream's screen imports our AppBar in place of its own (`substitutes/AppBar.tsx`).
vi.mock("./substitutes/AppBar", () => ({
  AppBar: (props: (typeof harness.appBars)[number]) => {
    harness.appBars.push(props);
    return null;
  },
}));
vi.mock("../../components/ui/useBarInset", () => ({ useContentTopInset: () => 0 }));
vi.mock("../../components/ui/EmptyState", () => ({ EmptyState: stub }));
vi.mock("../../components/ui/Toast", () => ({ Toast: stub }));
vi.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
vi.mock("../../components/ui/FilePreviewModal", () => ({ FilePreviewModal: stub }));
vi.mock("../../components/LoadingScreen", () => ({ LoadingScreen: stub }));
vi.mock("../../lib/attachmentDocument", () => ({
  attachmentTextAtom: () => null,
  noAttachmentText: null,
}));
vi.mock("../../lib/copyTextWithHaptic", () => ({ copyTextWithHaptic: () => {} }));
vi.mock("../../features/files/DelimitedFilePreview", () => ({ DelimitedFilePreview: stub }));
vi.mock("../../features/files/AudioFilePreview", () => ({ AudioFilePreview: stub }));
vi.mock("../../features/files/EpubFilePreview", () => ({ EpubFilePreview: stub }));
vi.mock("../../features/files/FilePreviewFeedback", () => ({
  FilePreviewLoading: stub,
  FilePreviewNotice: stub,
}));
vi.mock("../../features/files/FileMarkdownPreview", () => ({ FileMarkdownPreview: stub }));
vi.mock("../../features/files/FileTreeBrowser", () => ({ FileTreeBrowser: stub }));
vi.mock("../../features/files/preload-workspace-file", () => ({
  preloadWorkspaceFileContents: () => {},
}));
vi.mock("../../features/files/SourceFileSurface", () => ({ SourceFileSurface: stub }));
vi.mock("../../features/files/WorkspaceFileImagePreview", () => ({
  WorkspaceFileImagePreview: stub,
}));
vi.mock("../../features/files/WorkspaceFilePreviewError", () => ({
  WorkspaceFilePreviewError: stub,
}));
vi.mock("../../features/files/WorkspaceFileVideoPreview", () => ({
  WorkspaceFileVideoPreview: stub,
}));
vi.mock("../../features/files/WorkspaceFileWebPreview", () => ({ WorkspaceFileWebPreview: stub }));

import { ThreadFileScreen } from "../../features/files/ThreadFilesRouteScreen";

const requireNavigation = NodeModule.createRequire(
  NodeModule.createRequire(import.meta.url).resolve("@react-navigation/native/package.json"),
);
const { StackRouter, StackActions } = requireNavigation("@react-navigation/routers") as {
  StackRouter: typeof import("@react-navigation/native").StackRouter;
  StackActions: typeof import("@react-navigation/native").StackActions;
};

/** The stack after a chat opens `files` one after another, then the file's back is pressed. */
function pressBackToChat(files: ReadonlyArray<readonly string[]>, chatId = "thread") {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  const router = StackRouter({});
  const options = {
    routeNames: ["Home", "Thread", "ThreadFile"],
    routeParamList: {},
    routeGetIdList: {},
  };
  let state = router.getInitialState(options);
  const dispatch = (action: Parameters<typeof router.getStateForAction>[1]) => {
    const next = router.getStateForAction(state, action, options);
    if (!next) throw new Error(`Rejected ${action.type}`);
    state = router.getRehydratedState(next, options);
  };
  harness.dispatch = (action) => dispatch(action as Parameters<typeof dispatch>[0]);
  harness.getState = () => state;
  dispatch(StackActions.push("Thread", { environmentId: "env", threadId: chatId }));
  const chatKey = state.routes.at(-1)!.key;
  for (const path of files)
    dispatch(StackActions.push("ThreadFile", { environmentId: "env", threadId: "thread", path }));

  const container = document.body.appendChild(document.createElement("div"));
  const root = createRoot(container);
  harness.appBars.length = 0;
  try {
    const route = state.routes.at(-1)!;
    const props = { route } as unknown as Parameters<typeof ThreadFileScreen>[0];
    act(() => root.render(<ThreadFileScreen {...props} />));
    act(() => harness.appBars.at(-1)?.backInSplitView?.onPress?.());
  } finally {
    act(() => root.unmount());
    container.remove();
  }
  return {
    routes: state.routes.map((route) => route.name),
    chatKept: state.routes[1]?.key === chatKey,
  };
}

/**
 * Contract: beside the list, a file's back button ("Return to chat") goes back to the chat under
 * it, so the file leaves to the right the way it came. A replace would bring a new chat in from
 * the right, the way a page goes deeper.
 */
it("goes back to the chat a file was opened from", () => {
  expect(pressBackToChat([["src", "a.ts"]])).toEqual({
    routes: ["Home", "Thread"],
    chatKept: true,
  });
});

it("goes back past every file opened on the way", () => {
  expect(pressBackToChat([["a.ts"], ["b.ts"]])).toEqual({
    routes: ["Home", "Thread"],
    chatKept: true,
  });
});

it("opens the file's chat when another chat is under it", () => {
  expect(pressBackToChat([["a.ts"]], "other")).toEqual({
    routes: ["Home", "Thread", "Thread"],
    chatKept: true,
  });
});
