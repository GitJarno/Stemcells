import * as NodeFS from "node:fs";
import * as NodeModule from "node:module";
import * as NodePath from "node:path";
import * as NodeURL from "node:url";

import * as UpstreamHostPressureDismissals from "@t3tools/client-runtime/host-pressure-dismissals";
import * as UpstreamSubagentDisplay from "@t3tools/client-runtime/state/subagent-display";
import * as UpstreamSubagentRuntime from "@t3tools/client-runtime/state/subagentRuntime";
import * as UpstreamThreadExecution from "@t3tools/client-runtime/state/thread-execution";
import * as UpstreamThreadSubagents from "@t3tools/client-runtime/state/thread-subagents";
import * as UpstreamThreads from "@t3tools/client-runtime/state/threads";
import * as UpstreamT3ToolSummary from "@t3tools/client-runtime/t3ToolSummary";
import * as UpstreamThreadReference from "@t3tools/client-runtime/thread-reference";
import * as UpstreamFavicon from "@t3tools/shared/favicon";
import * as UpstreamT3McpTools from "@t3tools/shared/t3McpToolPresentation";
import * as UpstreamThreadLinks from "@t3tools/shared/threadLinks";
import { EnvironmentId, ThreadId } from "@t3tools/contracts";
import { createServer, type Plugin, type UserConfig } from "vite-plus";
import { describe, expect, expectTypeOf, it, vi } from "vite-plus/test";

import phoneTestConfig from "../../../../vite.config";
import * as OurFavicon from "./favicon";
import * as OurHostPressureDismissals from "./hostPressureDismissals";
import * as OurSubagentDisplay from "./subagentDisplay";
import * as OurSubagentRuntime from "./subagentRuntime";
import { PACKAGES, SUBSTITUTES } from "./substitutes.cjs";
import * as OurT3McpTools from "./t3McpToolPresentation";
import * as OurT3ToolSummary from "./t3ToolSummary";
import * as OurThreadExecution from "./threadExecution";
import * as OurThreadLinks from "./threadLinks";
import * as OurThreadReference from "./threadReference";
import * as OurThreads from "./threads";
import * as OurThreadSubagents from "./threadSubagents";

// The list's native side can't load in Node; the top-anchoring case reads what the wrap hands it.
vi.mock("@legendapp/list/keyboard", () => ({
  KeyboardAwareLegendList: () => null,
  useKeyboardChatComposerInset: () => null,
  useKeyboardScrollToEnd: () => null,
}));

/**
 * Contract: the phone's builds (Metro, for the app; Vite, for its tests) hand
 * upstream's views our substitute for each module in `SUBSTITUTES`, and each
 * substitute still exports what its upstream module does. If this fails after
 * a sync, a phone view fetches favicons again or shows T3's mark.
 */

const here = NodePath.dirname(NodeURL.fileURLToPath(import.meta.url));
const repoRoot = NodePath.resolve(here, "../../../../../..");
const phoneRoot = NodePath.join(repoRoot, "apps/mobile");
const fromRepo = (file: string) => NodePath.join(repoRoot, file);
const substitutes: Readonly<Record<string, string>> = SUBSTITUTES;

interface Case {
  /** The names upstream's module exports, and the names the substitute does. */
  readonly exports: readonly [upstream: ReadonlyArray<string>, substitute: ReadonlyArray<string>];
  /** Upstream files that import the module: by which specifier, and which names. */
  readonly importers: Readonly<Record<string, readonly [string, ReadonlyArray<string>]>>;
}

/**
 * A view's exported names, from its source: Node can't load React Native, so
 * the views' cases read their `export`s, and their types are checked below.
 */
function exportsOf(file: string): string[] {
  const source = NodeFS.readFileSync(file, "utf8");
  const declared = [...source.matchAll(/^export (?:async )?(?:function|const|let|class) (\w+)/gm)];
  const listed = [...source.matchAll(/^export \{([^}]*)\}/gm)].flatMap((match) =>
    match[1]!.split(",").map((name) => name.trim()),
  );
  // A substitute that wraps one export passes the rest on from upstream's module.
  const passed = [...source.matchAll(/^export \* from "(\.[^"]+)";/gm)].flatMap((match) =>
    exportsOf(
      [".tsx", ".ts"]
        .map((extension) => NodePath.resolve(NodePath.dirname(file), match[1]!) + extension)
        .find((candidate) => NodeFS.existsSync(candidate))!,
    ),
  );
  const byDefault = /^export default /m.test(source) ? ["default"] : [];
  return [
    ...new Set([...declared.map((match) => match[1]!), ...listed, ...passed, ...byDefault]),
  ].filter((name) => name !== "");
}

const view = (upstream: string, ours: string) =>
  [exportsOf(fromRepo(upstream)), exportsOf(NodePath.join(here, ours))] as const;

const CASES: Readonly<Record<string, Case>> = {
  "apps/mobile/src/App.tsx": {
    exports: view("apps/mobile/src/App.tsx", "App.tsx"),
    // `index.ts` registers the default export.
    importers: { "apps/mobile/index.ts": ["./src/App", []] },
  },
  "apps/mobile/src/features/home/home-launch-splash.ts": {
    exports: view("apps/mobile/src/features/home/home-launch-splash.ts", "home-launch-splash.ts"),
    importers: {
      "apps/mobile/src/features/home/HomeScreen.tsx": [
        "./home-launch-splash",
        ["holdLaunchSplashForHomeRows", "settleLaunchSplashHomeRows"],
      ],
      "apps/mobile/src/App.tsx": [
        "./features/home/home-launch-splash",
        ["settleLaunchSplashHomeRows"],
      ],
    },
  },
  "packages/shared/src/favicon.ts": {
    exports: [
      Object.keys(UpstreamFavicon),
      Object.keys(OurFavicon satisfies typeof UpstreamFavicon),
    ],
    importers: {
      "apps/mobile/src/features/threads/thread-work-log.tsx": [
        "@t3tools/shared/favicon",
        ["toolActivityFaviconUrl"],
      ],
    },
  },
  "apps/mobile/src/components/T3Wordmark.tsx": {
    exports: view("apps/mobile/src/components/T3Wordmark.tsx", "T3Wordmark.tsx"),
    importers: {
      "apps/mobile/src/features/threads/thread-work-log.tsx": [
        "../../components/T3Wordmark",
        ["T3Wordmark"],
      ],
      "apps/mobile/src/components/CompactBrandTitle.tsx": ["./T3Wordmark", ["T3Wordmark"]],
    },
  },
  "apps/mobile/src/components/CompactBrandTitle.tsx": {
    exports: view("apps/mobile/src/components/CompactBrandTitle.tsx", "CompactBrandTitle.tsx"),
    importers: {
      "apps/mobile/src/features/layout/workspace/brand-header-options.tsx": [
        "../../../components/CompactBrandTitle",
        ["brandTitleOffset", "CompactBrandTitle"],
      ],
      "apps/mobile/src/features/layout/workspace/WorkspaceRootScreen.tsx": [
        "../../../components/CompactBrandTitle",
        ["CompactBrandTitle"],
      ],
      "apps/mobile/src/features/layout/workspace/WorkspaceBrandTitle.tsx": [
        "../../../components/CompactBrandTitle",
        ["CompactBrandTitle"],
      ],
    },
  },
  "apps/mobile/src/features/layout/workspace/brand-header-options.tsx": {
    exports: view(
      "apps/mobile/src/features/layout/workspace/brand-header-options.tsx",
      "brand-header-options.tsx",
    ),
    importers: {
      "apps/mobile/src/Stack.tsx": [
        "./features/layout/workspace/brand-header-options",
        ["getCompactBrandHeaderOptions"],
      ],
      "apps/mobile/src/features/layout/workspace/WorkspaceListHeader.tsx": [
        "./brand-header-options",
        ["getConnectionAwareBrandHeaderOptions"],
      ],
      "apps/mobile/src/features/layout/workspace/WorkspaceSidebarColumn.tsx": [
        "./brand-header-options",
        ["getCompactBrandHeaderOptions"],
      ],
    },
  },
  "apps/mobile/src/components/BrandMark.tsx": {
    exports: view("apps/mobile/src/components/BrandMark.tsx", "BrandMark.tsx"),
    importers: {
      "apps/mobile/src/components/LoadingScreen.tsx": ["./BrandMark", ["BrandMark"]],
    },
  },
  "apps/mobile/src/components/brandAssets.ts": {
    exports: view("apps/mobile/src/components/brandAssets.ts", "brandAssets.ts"),
    importers: {
      "apps/mobile/src/components/BrandMark.tsx": ["./brandAssets", ["T3_CODE_BRAND_MARK_SOURCE"]],
    },
  },
  "packages/shared/src/t3McpToolPresentation.ts": {
    exports: [
      Object.keys(UpstreamT3McpTools),
      Object.keys(OurT3McpTools satisfies typeof UpstreamT3McpTools),
    ],
    importers: {
      "packages/client-runtime/src/work-log/threadFeed.ts": [
        "@t3tools/shared/t3McpToolPresentation",
        ["resolveT3McpToolDefinition"],
      ],
      // The phone's translated presentation names a tool by the definition it reads here.
      "packages/shared/src/t3McpToolPresentationCopy.ts": [
        "./t3McpToolPresentation.ts",
        ["resolveT3McpToolDefinition"],
      ],
      "packages/client-runtime/src/work-log/presentation.ts": [
        "@t3tools/shared/t3McpToolPresentation",
        ["resolveT3McpToolDefinition"],
      ],
    },
  },
  "packages/client-runtime/src/t3ToolSummary.ts": {
    exports: [
      Object.keys(UpstreamT3ToolSummary),
      Object.keys(OurT3ToolSummary satisfies typeof UpstreamT3ToolSummary),
    ],
    importers: {
      "packages/client-runtime/src/work-log/presentation.ts": [
        "@t3tools/client-runtime/t3ToolSummary",
        ["summarizeT3ToolCalls"],
      ],
    },
  },
  "apps/mobile/src/features/threads/ThreadComposer.tsx": {
    exports: view("apps/mobile/src/features/threads/ThreadComposer.tsx", "ThreadComposer.tsx"),
    importers: {
      "apps/mobile/src/features/threads/ThreadDetailScreen.tsx": [
        "./ThreadComposer",
        ["ThreadComposer"],
      ],
    },
  },
  "apps/mobile/src/components/ComposerEditor.tsx": {
    exports: view("apps/mobile/src/components/ComposerEditor.tsx", "ComposerEditor.tsx"),
    importers: {
      "apps/mobile/src/features/threads/ThreadComposer.tsx": [
        "../../components/ComposerEditor",
        ["ComposerEditor"],
      ],
    },
  },
  "apps/mobile/src/components/ComposerAttachmentStrip.tsx": {
    exports: view(
      "apps/mobile/src/components/ComposerAttachmentStrip.tsx",
      "ComposerAttachmentStrip.tsx",
    ),
    importers: {
      "apps/mobile/src/features/threads/ThreadComposer.tsx": [
        "../../components/ComposerAttachmentStrip",
        ["ComposerAttachmentStrip"],
      ],
    },
  },
  "apps/mobile/src/features/threads/ThreadHeader.tsx": {
    exports: view("apps/mobile/src/features/threads/ThreadHeader.tsx", "ThreadHeader.tsx"),
    importers: {
      "apps/mobile/src/features/threads/ThreadRouteScreen.tsx": [
        "./ThreadHeader",
        ["ThreadHeader"],
      ],
      "apps/mobile/src/features/threads/DraftThreadHeader.tsx": [
        "./ThreadHeader",
        ["ThreadHeader"],
      ],
    },
  },
  "apps/mobile/src/features/threads/DraftEnvironmentControl.tsx": {
    exports: view(
      "apps/mobile/src/features/threads/DraftEnvironmentControl.tsx",
      "DraftEnvironmentControl.tsx",
    ),
    importers: {
      "apps/mobile/src/features/threads/NewTaskDraftScreen.tsx": [
        "./DraftEnvironmentControl",
        ["DraftEnvironmentControl"],
      ],
    },
  },
  "apps/mobile/src/components/ComposerToolbar.tsx": {
    exports: view("apps/mobile/src/components/ComposerToolbar.tsx", "ComposerToolbar.tsx"),
    importers: {
      "apps/mobile/src/features/threads/NewTaskDraftScreen.tsx": [
        "../../components/ComposerToolbar",
        ["ComposerInlineControl"],
      ],
      "apps/mobile/src/features/threads/ThreadComposer.tsx": [
        "../../components/ComposerToolbar",
        ["ComposerActionButton", "ComposerInlineControl"],
      ],
      "apps/mobile/src/components/ComposerModelControl.tsx": [
        "./ComposerToolbar",
        ["ComposerInlineControl"],
      ],
    },
  },
  "apps/mobile/src/components/ui/AppBar.tsx": {
    exports: view("apps/mobile/src/components/ui/AppBar.tsx", "AppBar.tsx"),
    importers: {
      // A chat's header, the one bar the substitute changes.
      "apps/mobile/src/features/threads/ThreadHeader.tsx": [
        "../../components/ui/AppBar",
        ["AppBar"],
      ],
    },
  },
  "apps/mobile/src/features/layout/useSidebarToggle.ts": {
    exports: view("apps/mobile/src/features/layout/useSidebarToggle.ts", "useSidebarToggle.ts"),
    importers: {
      // The bar a chat's header draws, whose button the substitute takes away on the open Duo.
      "apps/mobile/src/components/ui/AppBar.tsx": [
        "../../features/layout/useSidebarToggle",
        ["useSidebarToggle"],
      ],
    },
  },
  "apps/mobile/src/features/usage/UsageDailyChart.ios.tsx": {
    exports: view("apps/mobile/src/features/usage/UsageDailyChart.ios.tsx", "UsageDailyChart.tsx"),
    importers: {
      "apps/mobile/src/features/usage/UsageRouteScreen.tsx": [
        "./UsageDailyChart",
        ["UsageDailyChart"],
      ],
    },
  },
  "apps/mobile/src/features/usage/UsageDailyChart.tsx": {
    exports: view("apps/mobile/src/features/usage/UsageDailyChart.tsx", "UsageDailyChart.tsx"),
    importers: {
      "apps/mobile/src/features/usage/UsageRouteScreen.tsx": [
        "./UsageDailyChart",
        ["UsageDailyChart"],
      ],
    },
  },
  "apps/mobile/src/features/usage/usageProviders.ts": {
    exports: view("apps/mobile/src/features/usage/usageProviders.ts", "usageProviders.ts"),
    importers: {
      "apps/mobile/src/features/usage/UsageRouteScreen.tsx": [
        "./usageProviders",
        ["useProviderColors"],
      ],
      "apps/mobile/src/features/usage/UsageLimitsSection.tsx": [
        "./usageProviders",
        ["useProviderColors"],
      ],
      "apps/mobile/src/features/usage/UsageLimitsPooled.tsx": [
        "./usageProviders",
        ["useProviderColors"],
      ],
    },
  },
  "apps/mobile/src/native/NativeScrollViewMarker.tsx": {
    exports: view(
      "apps/mobile/src/native/NativeScrollViewMarker.tsx",
      "NativeScrollViewMarker.tsx",
    ),
    importers: {
      "apps/mobile/src/features/home/HomeScreen.tsx": [
        "../../native/NativeScrollViewMarker",
        ["NativeScrollViewMarker"],
      ],
      "apps/mobile/src/features/threads/ThreadFeed.tsx": [
        "../../native/NativeScrollViewMarker",
        ["NativeScrollViewMarker"],
      ],
    },
  },
  "apps/mobile/src/features/home/HomeScreen.tsx": {
    exports: view("apps/mobile/src/features/home/HomeScreen.tsx", "HomeScreen.tsx"),
    importers: {
      "apps/mobile/src/features/home/HomeRouteScreen.tsx": ["./HomeScreen", ["HomeScreen"]],
    },
  },
  "apps/mobile/src/features/threads/floating-working-control.tsx": {
    exports: view(
      "apps/mobile/src/features/threads/floating-working-control.tsx",
      "floating-working-control.tsx",
    ),
    importers: {
      "apps/mobile/src/features/threads/ThreadDetailScreen.tsx": [
        "./floating-working-control",
        ["FLOATING_WORKING_CONTROL_COVERAGE", "FloatingWorkingControl"],
      ],
    },
  },
  "apps/mobile/src/features/browser/browser-preview-button.tsx": {
    exports: view(
      "apps/mobile/src/features/browser/browser-preview-button.tsx",
      "browser-preview-button.tsx",
    ),
    importers: {
      "apps/mobile/src/features/threads/floating-working-control.tsx": [
        "../browser/browser-preview-button",
        ["BrowserPreviewButton"],
      ],
    },
  },
  "apps/mobile/src/features/browser/ThreadBrowserFloat.tsx": {
    exports: view(
      "apps/mobile/src/features/browser/ThreadBrowserFloat.tsx",
      "ThreadBrowserFloat.tsx",
    ),
    importers: {
      "apps/mobile/src/features/threads/ThreadDetailScreen.tsx": [
        "../browser/ThreadBrowserFloat",
        ["ThreadBrowserFloat"],
      ],
    },
  },
  "apps/mobile/src/features/home/ThreadListFilters.tsx": {
    exports: view("apps/mobile/src/features/home/ThreadListFilters.tsx", "ThreadListFilters.tsx"),
    importers: {
      "apps/mobile/src/features/home/HomeScreen.tsx": [
        "./ThreadListFilters",
        ["ThreadListFilters"],
      ],
    },
  },
  "apps/mobile/src/features/home/ThreadUndoNotice.tsx": {
    exports: view("apps/mobile/src/features/home/ThreadUndoNotice.tsx", "ThreadUndoNotice.tsx"),
    importers: {
      "apps/mobile/src/features/home/HomeScreen.tsx": ["./ThreadUndoNotice", ["ThreadUndoNotice"]],
      "apps/mobile/src/features/threads/ThreadNavigationSidebar.tsx": [
        "../home/ThreadUndoNotice",
        ["ThreadUndoNotice"],
      ],
    },
  },
  "apps/mobile/src/features/home/thread-undo-notice.ts": {
    exports: view("apps/mobile/src/features/home/thread-undo-notice.ts", "thread-undo-notice.ts"),
    importers: {
      "apps/mobile/src/features/home/ThreadUndoNotice.tsx": [
        "./thread-undo-notice",
        ["useThreadUndoNotice"],
      ],
    },
  },
  "packages/client-runtime/src/hostPressureDismissals.ts": {
    exports: [
      Object.keys(UpstreamHostPressureDismissals),
      Object.keys(OurHostPressureDismissals satisfies typeof UpstreamHostPressureDismissals),
    ],
    importers: {
      "apps/mobile/src/features/home/HostPressurePill.tsx": [
        "@t3tools/client-runtime/host-pressure-dismissals",
        ["shownHostPressureKinds"],
      ],
    },
  },
  "apps/mobile/src/features/home/workspace-connection-status.ts": {
    exports: view(
      "apps/mobile/src/features/home/workspace-connection-status.ts",
      "workspace-connection-status.ts",
    ),
    importers: {
      "apps/mobile/src/features/home/WorkspaceConnectionTitle.tsx": [
        "./workspace-connection-status",
        ["workspaceConnectionStatusPresentation"],
      ],
    },
  },
  "apps/mobile/src/features/home/WorkspaceConnectionTitle.tsx": {
    exports: view(
      "apps/mobile/src/features/home/WorkspaceConnectionTitle.tsx",
      "WorkspaceConnectionTitle.tsx",
    ),
    importers: {
      "apps/mobile/src/Stack.tsx": [
        "./features/home/WorkspaceConnectionTitle",
        ["WorkspaceConnectionStatusProvider"],
      ],
      "apps/mobile/src/features/layout/workspace/WorkspaceRootScreen.tsx": [
        "../../home/WorkspaceConnectionTitle",
        ["WorkspaceConnectionTitle"],
      ],
      "apps/mobile/src/features/layout/workspace/brand-header-options.tsx": [
        "../../home/WorkspaceConnectionTitle",
        ["WorkspaceConnectionTitle"],
      ],
    },
  },
  "apps/mobile/src/features/threads/thread-list-v2-row-appearance.ts": {
    exports: view(
      "apps/mobile/src/features/threads/thread-list-v2-row-appearance.ts",
      "thread-list-v2-row-appearance.ts",
    ),
    importers: {
      "apps/mobile/src/features/threads/thread-list-v2-items.tsx": [
        "./thread-list-v2-row-appearance",
        [
          "THREAD_LIST_V2_ROW_CONTENT_CLASS_NAME",
          "THREAD_LIST_V2_ROW_DIVIDERS",
          "getThreadListV2RowAppearance",
          "getThreadListV2NewBranchMenuTitle",
        ],
      ],
    },
  },
  "apps/mobile/src/features/threads/thread-row-emphasis.ts": {
    exports: view(
      "apps/mobile/src/features/threads/thread-row-emphasis.ts",
      "thread-row-emphasis.ts",
    ),
    importers: {
      "apps/mobile/src/features/threads/thread-list-v2-items.tsx": [
        "./thread-row-emphasis",
        ["shouldFadeThreadRow"],
      ],
    },
  },
  "apps/mobile/src/features/threads/threadFeedEndFollow.ts": {
    exports: view(
      "apps/mobile/src/features/threads/threadFeedEndFollow.ts",
      "threadFeedEndFollow.ts",
    ),
    importers: {
      "apps/mobile/src/features/threads/ThreadFeed.tsx": [
        "./threadFeedEndFollow",
        ["THREAD_FEED_MAINTAIN_SCROLL_AT_END"],
      ],
    },
  },
  "apps/mobile/src/features/threads/threadListAnimations.ts": {
    exports: view(
      "apps/mobile/src/features/threads/threadListAnimations.ts",
      "threadListAnimations.ts",
    ),
    importers: {
      "apps/mobile/src/features/home/HomeScreen.tsx": [
        "../threads/threadListAnimations",
        ["THREAD_LIST_ROW_LAYOUT"],
      ],
      "apps/mobile/src/features/threads/ThreadNavigationSidebar.tsx": [
        "./threadListAnimations",
        ["THREAD_LIST_ROW_LAYOUT"],
      ],
    },
  },
  "apps/mobile/src/features/threads/use-thread-list-v2-shelf-preferences.ts": {
    exports: view(
      "apps/mobile/src/features/threads/use-thread-list-v2-shelf-preferences.ts",
      "use-thread-list-v2-shelf-preferences.ts",
    ),
    importers: {
      "apps/mobile/src/features/home/HomeScreen.tsx": [
        "../threads/use-thread-list-v2-shelf-preferences",
        ["useThreadListV2ShelfPreferences"],
      ],
    },
  },
  "apps/mobile/src/features/threads/useThreadListV2.ts": {
    exports: view("apps/mobile/src/features/threads/useThreadListV2.ts", "useThreadListV2.ts"),
    importers: {
      "apps/mobile/src/features/home/HomeScreen.tsx": [
        "../threads/useThreadListV2",
        ["useThreadListV2"],
      ],
      "apps/mobile/src/features/threads/ThreadNavigationSidebar.tsx": [
        "./useThreadListV2",
        ["useThreadListV2"],
      ],
    },
  },
  "apps/mobile/src/features/threads/ComposerAttachmentButton.tsx": {
    exports: view(
      "apps/mobile/src/features/threads/ComposerAttachmentButton.tsx",
      "ComposerAttachmentButton.tsx",
    ),
    importers: {
      "apps/mobile/src/features/threads/ThreadComposer.tsx": [
        "./ComposerAttachmentButton",
        ["ComposerAttachmentButton"],
      ],
      "apps/mobile/src/features/threads/QuestionAttachments.tsx": [
        "./ComposerAttachmentButton",
        ["ComposerAttachmentButton"],
      ],
    },
  },
  "apps/mobile/src/lib/enrichedLinkPresentation.ts": {
    exports: view("apps/mobile/src/lib/enrichedLinkPresentation.ts", "enrichedLinkPresentation.ts"),
    importers: {
      // A message's chips, and the composer's read-only markdown, draw through it.
      "apps/mobile/src/native/useEnrichedLinkVariants.ts": [
        "../lib/enrichedLinkPresentation",
        ["enrichedContextLinkPresentation"],
      ],
    },
  },
  "apps/mobile/src/lib/modelOptions.ts": {
    exports: view("apps/mobile/src/lib/modelOptions.ts", "modelOptions.ts"),
    importers: {
      // Every list of models a Cell, a new chat or a scheduled task picks from.
      "apps/mobile/src/features/threads/ThreadComposer.tsx": [
        "../../lib/modelOptions",
        ["buildModelOptions"],
      ],
      "apps/mobile/src/features/threads/ThreadSettingsSheet.tsx": [
        "../../lib/modelOptions",
        ["buildModelOptions"],
      ],
      "apps/mobile/src/features/threads/new-task-flow-provider.tsx": [
        "../../lib/modelOptions",
        [
          "buildModelOptions",
          "resolveDefaultableModelSelection",
          "resolveSelectableModelSelection",
        ],
      ],
      "apps/mobile/src/features/threads/NewTaskDraftScreen.tsx": [
        "../../lib/modelOptions",
        ["resolveSelectableModelSelection"],
      ],
      "apps/mobile/src/features/settings/scheduledTaskDraft.ts": [
        "../../lib/modelOptions",
        ["buildModelOptions", "resolveDefaultableModelSelection"],
      ],
      "apps/mobile/src/features/settings/ScheduledTaskPickerScreens.tsx": [
        "../../lib/modelOptions",
        ["buildModelOptions"],
      ],
      "apps/mobile/src/features/settings/SettingsScheduledTasksRouteScreen.tsx": [
        "../../lib/modelOptions",
        ["buildModelOptions"],
      ],
    },
  },
  "apps/mobile/src/features/threads/ThreadDetailScreen.tsx": {
    exports: view(
      "apps/mobile/src/features/threads/ThreadDetailScreen.tsx",
      "ThreadDetailScreen.tsx",
    ),
    importers: {
      // The chat on screen, told to the words in it.
      "apps/mobile/src/features/threads/ThreadScreenHost.tsx": [
        "./ThreadDetailScreen",
        ["ThreadDetailScreen"],
      ],
    },
  },
  "apps/mobile/src/features/threads/NewTaskRouteScreen.tsx": {
    exports: view(
      "apps/mobile/src/features/threads/NewTaskRouteScreen.tsx",
      "NewTaskRouteScreen.tsx",
    ),
    importers: {
      // The new chat's project list, a screen of the stack.
      "apps/mobile/src/Stack.tsx": [
        "./features/threads/NewTaskRouteScreen",
        ["NewTaskRouteScreen"],
      ],
    },
  },
  "apps/mobile/src/native/SelectableMarkdownText.tsx": {
    exports: view(
      "apps/mobile/src/native/SelectableMarkdownText.tsx",
      "SelectableMarkdownText.tsx",
    ),
    importers: {
      // A message's words, where another Cell's name is its pill.
      "apps/mobile/src/features/threads/ThreadFeed.tsx": [
        "../../native/SelectableMarkdownText",
        ["SelectableMarkdownText"],
      ],
    },
  },
  "apps/mobile/src/components/ui/Dialog.tsx": {
    exports: view("apps/mobile/src/components/ui/Dialog.tsx", "Dialog.tsx"),
    importers: {
      // A home row's alerts, in Cell words.
      "apps/mobile/src/features/home/useThreadListActions.ts": ["../../components/ui/Dialog", []],
    },
  },
  "apps/mobile/src/components/ui/FilePreviewGallery.tsx": {
    exports: view("apps/mobile/src/components/ui/FilePreviewGallery.tsx", "FilePreviewGallery.tsx"),
    importers: {
      // A picture tapped in a chat pages through every picture in the chat.
      "apps/mobile/src/features/threads/ThreadFeed.tsx": [
        "../../components/ui/FilePreviewGallery",
        ["useFilePreviewGallery"],
      ],
      "apps/mobile/src/features/threads/ThreadMarkdownImage.tsx": [
        "../../components/ui/FilePreviewGallery",
        ["useFilePreviewGallery"],
      ],
    },
  },
  "apps/mobile/src/lib/attachmentDownload.ts": {
    exports: view("apps/mobile/src/lib/attachmentDownload.ts", "attachmentDownload.ts"),
    importers: {
      // The long-press menu's Share, on a chat's video, picture or file and in the file viewer.
      "apps/mobile/src/state/mediaActions.ts": [
        "../lib/attachmentDownload",
        ["downloadAndShareAttachment"],
      ],
      "apps/mobile/src/components/ui/FilePreviewSession.tsx": [
        "../../lib/attachmentDownload",
        ["downloadAndShareAttachment"],
      ],
    },
  },
  "apps/mobile/src/lib/composerImages.ts": {
    exports: view("apps/mobile/src/lib/composerImages.ts", "composerImages.ts"),
    importers: {
      // Add to Chat's originals join the draft through the composer's photo picking.
      "apps/mobile/src/state/use-composer-attachment-actions.ts": [
        "../lib/composerImages",
        ["pickComposerMedia"],
      ],
      // Whether an attachment uploads as an image, which a model is handed whole, or a file.
      "apps/mobile/src/lib/attachmentUpload.ts": [
        "./composerImages",
        ["isComposerImageAttachment"],
      ],
    },
  },
  "packages/client-runtime/src/state/subagentDisplay.ts": {
    exports: [
      Object.keys(UpstreamSubagentDisplay),
      Object.keys(OurSubagentDisplay satisfies typeof UpstreamSubagentDisplay),
    ],
    importers: {
      "packages/client-runtime/src/work-log/threadFeed.ts": [
        "../state/subagentDisplay.ts",
        ["formatSubagentDisplayTitle"],
      ],
    },
  },
  "packages/client-runtime/src/state/threadExecution.ts": {
    exports: [
      Object.keys(UpstreamThreadExecution),
      Object.keys(OurThreadExecution satisfies typeof UpstreamThreadExecution),
    ],
    importers: {
      // The background-work line over the composer, and its sheet.
      "apps/mobile/src/features/threads/ThreadDetailScreen.tsx": [
        "@t3tools/client-runtime/state/thread-execution",
        ["presentPendingBackgroundWork"],
      ],
      "apps/mobile/src/features/threads/ThreadBackgroundWorkSheet.tsx": [
        "@t3tools/client-runtime/state/thread-execution",
        ["presentPendingBackgroundWork"],
      ],
    },
  },
  "packages/client-runtime/src/state/threads.ts": {
    exports: [
      Object.keys(UpstreamThreads),
      Object.keys(OurThreads satisfies typeof UpstreamThreads),
    ],
    importers: {
      // The line over Subcells waiting on the person.
      "apps/mobile/src/features/threads/ThreadDetailScreen.tsx": [
        "@t3tools/client-runtime/state/threads",
        ["childThreadInputsTitle"],
      ],
    },
  },
  "packages/client-runtime/src/state/subagentRuntime.ts": {
    exports: [
      Object.keys(UpstreamSubagentRuntime),
      Object.keys(OurSubagentRuntime satisfies typeof UpstreamSubagentRuntime),
    ],
    importers: {
      "apps/mobile/src/features/threads/thread-workflow-opening.tsx": [
        "@t3tools/client-runtime/state/subagentRuntime",
        ["workflowOpeningHeadline"],
      ],
    },
  },
  "packages/client-runtime/src/state/threadSubagents.ts": {
    exports: [
      Object.keys(UpstreamThreadSubagents),
      Object.keys(OurThreadSubagents satisfies typeof UpstreamThreadSubagents),
    ],
    importers: {
      "apps/mobile/src/features/threads/ThreadDetailScreen.tsx": [
        "@t3tools/client-runtime/state/thread-subagents",
        ["resolveSubagentPillSegment"],
      ],
    },
  },
  "packages/shared/src/threadLinks.ts": {
    exports: [
      Object.keys(UpstreamThreadLinks),
      Object.keys(OurThreadLinks satisfies typeof UpstreamThreadLinks),
    ],
    importers: {
      // Copy link on a Cell's chip in a message.
      "apps/mobile/src/features/threads/ThreadFeed.tsx": [
        "@t3tools/shared/threadLinks",
        ["hostedThreadLink"],
      ],
    },
  },
  "packages/client-runtime/src/threadReference.ts": {
    exports: [
      Object.keys(UpstreamThreadReference),
      Object.keys(OurThreadReference satisfies typeof UpstreamThreadReference),
    ],
    importers: {
      // Copy Cell on a Cell's card, and a hardware keyboard's shortcut in a chat.
      "apps/mobile/src/features/threads/thread-list-v2-items.tsx": [
        "@t3tools/client-runtime/thread-reference",
        ["threadChipCopyTarget"],
      ],
      "apps/mobile/src/features/keyboard/HardwareKeyboardCommandProvider.tsx": [
        "@t3tools/client-runtime/thread-reference",
        ["resolveThreadReferenceCopyTarget"],
      ],
    },
  },
};

/**
 * Each package substituted by name: upstream's file that imports it, and what that file calls
 * of it, or says as written where what we replace is a view and the prop we wrap.
 */
const PACKAGE_CASES: Readonly<
  Record<
    string,
    {
      readonly importer: string;
      readonly calls: ReadonlyArray<string>;
      readonly says?: ReadonlyArray<string>;
    }
  >
> = {
  // Upstream hides the launch screen once its preferences and cached Cells are read.
  "expo-splash-screen": {
    importer: "apps/mobile/src/App.tsx",
    calls: ["hide"],
  },
  "expo-image-picker": {
    importer: "apps/mobile/src/lib/composerImages.ts",
    calls: ["launchImageLibraryAsync"],
  },
  "expo-observe": {
    importer: "apps/mobile/src/features/observability/observe.ts",
    calls: ["configure", "dispatchEvents", "reportError"],
  },
  "react-native-enriched-markdown": {
    importer: "apps/mobile/src/native/EnrichedMarkdownText.tsx",
    calls: [],
    // A reply's markdown goes through the view we wrap, with its own code renderer for ours
    // to fall back on, a block says whether its fence has closed, and its pictures come through
    // the image renderer, which ours frames.
    says: [
      "<EnrichedMarkdownText",
      "renderers={renderers}",
      "block.isComplete",
      "image: renderImage",
    ],
  },
  "@legendapp/list/keyboard": {
    importer: "apps/mobile/src/features/threads/ThreadFeed.tsx",
    calls: [],
    // The chat's feed is this list, asked to hold a short chat at its end and its rows in place,
    // with a spacer under a sent message and its ref handed back for the feed's own use; keyed by
    // its chat as the send's ghosts key it (`send/feedScroll.ts`), and ready once it shows its
    // rows (`send/feedScrollRef.ts`).
    says: [
      "<KeyboardAwareLegendList",
      "alignItemsAtEnd\n",
      "maintainVisibleContentPosition\n",
      "{...(anchoredEndSpace ? { anchoredEndSpace } : {})}",
      "maintainScrollAtEnd={",
      "ref={attachList}",
      "dataKey={feedThreadKey}",
      "onReady={() => {",
      "const feedThreadKey = scopedThreadKey(props.environmentId, props.threadId);",
    ],
  },
};
const packages: Readonly<Record<string, string>> = PACKAGES;
const packageExpectations = Object.entries(PACKAGE_CASES).map(([name, { importer }]) => ({
  name,
  importer: fromRepo(importer),
  substitute: NodePath.join(here, packages[name]!),
}));
/** A package's own file, which must keep the package it imports. */
const insidePackage = NodePath.join(phoneRoot, "node_modules/expo/build/Expo.js");

const substitutePath = (upstream: string) => NodePath.join(here, substitutes[upstream]!);

/** How a file in our folder names the upstream module: a package as is, a file by its path. */
const fromOurs = (specifier: string, upstream: string) =>
  specifier.startsWith(".")
    ? `./${NodePath.relative(here, fromRepo(upstream)).replace(/\.tsx?$/, "")}`
    : specifier;

const expectations = Object.entries(CASES).flatMap(([upstream, { importers }]) =>
  Object.entries(importers).map(([importer, [specifier]]) => ({
    key: `${specifier} from ${importer}`,
    specifier,
    specifierFromOurs: fromOurs(specifier, upstream),
    importer: fromRepo(importer),
    upstream: fromRepo(upstream),
    substitute: substitutePath(upstream),
  })),
);

function importedNames(source: string, specifier: string): string[] {
  const from = specifier.replaceAll(/[/.]/g, (char) => `\\${char}`);
  const pattern = new RegExp(`(?:import|export)\\s*\\{([^}]*)\\}\\s*from\\s*["']${from}["']`, "g");
  return [...source.matchAll(pattern)].flatMap((match) =>
    // An import renamed locally (`a as b`) still imports `a`.
    match[1]!.split(",").map((name) =>
      name
        .trim()
        .replace(/^type\s+/, "")
        .replace(/\s+as\s+\w+$/, ""),
    ),
  );
}

type Resolution = { readonly type: string; readonly filePath?: string };
type ResolveRequest = (context: object, moduleName: string, platform: string | null) => Resolution;

describe("the phone's substitutes for upstream modules", () => {
  it("has a case here for every substitute, and every file exists", () => {
    expect(Object.keys(CASES).toSorted()).toEqual(Object.keys(substitutes).toSorted());
    for (const upstream of Object.keys(substitutes)) {
      expect(NodeFS.existsSync(fromRepo(upstream)), upstream).toBe(true);
      expect(NodeFS.existsSync(substitutePath(upstream)), substitutes[upstream]).toBe(true);
    }
  });

  it("has a case here for every package substitute, and every file exists", () => {
    expect(Object.keys(PACKAGE_CASES).toSorted()).toEqual(Object.keys(packages).toSorted());
    for (const { importer, substitute } of packageExpectations) {
      expect(NodeFS.existsSync(importer), importer).toBe(true);
      expect(NodeFS.existsSync(substitute), substitute).toBe(true);
    }
  });

  it("keeps the splash up before loading the app", () => {
    const startup = NodeFS.readFileSync(fromRepo("apps/mobile/src/startup.ts"), "utf8");
    expect(startup).toContain('import * as SplashScreen from "expo-splash-screen"');
    expect(startup).toContain("SplashScreen.preventAutoHideAsync()");
  });

  it("upstream still imports each substituted package and calls what we replace", () => {
    for (const [name, { importer, calls, says = [] }] of Object.entries(PACKAGE_CASES)) {
      const source = NodeFS.readFileSync(fromRepo(importer), "utf8");
      expect(source, importer).toMatch(new RegExp(`(?:from |import\\()"${name}"`));
      for (const call of calls) expect(source, importer).toContain(`.${call}(`);
      for (const words of says) expect(source, importer).toContain(words);
    }
  });

  it("each substitute exports every name its upstream module does", () => {
    for (const [
      upstream,
      {
        exports: [theirs, ours],
      },
    ] of Object.entries(CASES)) {
      expect(theirs.length, upstream).toBeGreaterThan(0);
      expect(ours.toSorted(), upstream).toEqual(theirs.toSorted());
    }
  });

  it("the views' substitutes have their upstream modules' types", () => {
    // Checked by the phone's typecheck: the views can't load in Node.
    expectTypeOf<typeof import("./T3Wordmark")>().toEqualTypeOf<
      typeof import("../../../components/T3Wordmark")
    >();
    expectTypeOf<typeof import("./CompactBrandTitle")>().toEqualTypeOf<
      typeof import("../../../components/CompactBrandTitle")
    >();
    expectTypeOf<typeof import("./brand-header-options")>().toEqualTypeOf<
      typeof import("../../../features/layout/workspace/brand-header-options")
    >();
    expectTypeOf<typeof import("./BrandMark")>().toEqualTypeOf<
      typeof import("../../../components/BrandMark")
    >();
    expectTypeOf<typeof import("./brandAssets")>().toEqualTypeOf<
      typeof import("../../../components/brandAssets")
    >();
    expectTypeOf<typeof import("./ThreadComposer")>().toEqualTypeOf<
      typeof import("../../../features/threads/ThreadComposer")
    >();
    expectTypeOf<typeof import("./ThreadHeader")>().toEqualTypeOf<
      typeof import("../../../features/threads/ThreadHeader")
    >();
    expectTypeOf<typeof import("./AppBar")>().toEqualTypeOf<
      typeof import("../../../components/ui/AppBar")
    >();
    expectTypeOf<typeof import("./useSidebarToggle")>().toEqualTypeOf<
      typeof import("../../../features/layout/useSidebarToggle")
    >();
    expectTypeOf<typeof import("./UsageDailyChart")>().toEqualTypeOf<
      typeof import("../../../features/usage/UsageDailyChart")
    >();
    expectTypeOf<typeof import("./usageProviders")>().toEqualTypeOf<
      typeof import("../../../features/usage/usageProviders")
    >();
    expectTypeOf<typeof import("./NativeScrollViewMarker")>().toEqualTypeOf<
      typeof import("../../../native/NativeScrollViewMarker")
    >();
    expectTypeOf<typeof import("./ThreadDetailScreen")>().toEqualTypeOf<
      typeof import("../../../features/threads/ThreadDetailScreen")
    >();
    expectTypeOf<typeof import("./NewTaskRouteScreen")>().toEqualTypeOf<
      typeof import("../../../features/threads/NewTaskRouteScreen")
    >();
    expectTypeOf<typeof import("./SelectableMarkdownText")>().toEqualTypeOf<
      typeof import("../../../native/SelectableMarkdownText")
    >();
    expectTypeOf<typeof import("./HomeScreen")>().toEqualTypeOf<
      typeof import("../../../features/home/HomeScreen")
    >();
    expectTypeOf<typeof import("./floating-working-control")>().toEqualTypeOf<
      typeof import("../../../features/threads/floating-working-control")
    >();
    expectTypeOf<typeof import("./browser-preview-button")>().toEqualTypeOf<
      typeof import("../../../features/browser/browser-preview-button")
    >();
    expectTypeOf<typeof import("./ThreadBrowserFloat")>().toEqualTypeOf<
      typeof import("../../../features/browser/ThreadBrowserFloat")
    >();
    expectTypeOf<typeof import("./ThreadListFilters")>().toEqualTypeOf<
      typeof import("../../../features/home/ThreadListFilters")
    >();
    expectTypeOf<typeof import("./ThreadUndoNotice")>().toEqualTypeOf<
      typeof import("../../../features/home/ThreadUndoNotice")
    >();
    expectTypeOf<typeof import("./thread-undo-notice")>().toEqualTypeOf<
      typeof import("../../../features/home/thread-undo-notice")
    >();
    expectTypeOf<typeof import("./WorkspaceConnectionTitle")>().toEqualTypeOf<
      typeof import("../../../features/home/WorkspaceConnectionTitle")
    >();
    expectTypeOf<typeof import("./workspace-connection-status")>().toEqualTypeOf<
      typeof import("../../../features/home/workspace-connection-status")
    >();
    // Its tokens are other strings and flags, of the same kinds.
    expectTypeOf<
      typeof import("./thread-list-v2-row-appearance").getThreadListV2RowAppearance
    >().toEqualTypeOf<
      typeof import("../../../features/threads/thread-list-v2-row-appearance").getThreadListV2RowAppearance
    >();
    expectTypeOf<typeof import("./thread-row-emphasis").shouldFadeThreadRow>().toEqualTypeOf<
      typeof import("../../../features/threads/thread-row-emphasis").shouldFadeThreadRow
    >();
    expectTypeOf<typeof import("./threadListAnimations")>().toEqualTypeOf<
      typeof import("../../../features/threads/threadListAnimations")
    >();
    expectTypeOf<typeof import("./use-thread-list-v2-shelf-preferences")>().toEqualTypeOf<
      typeof import("../../../features/threads/use-thread-list-v2-shelf-preferences")
    >();
    expectTypeOf<typeof import("./useThreadListV2")>().toEqualTypeOf<
      typeof import("../../../features/threads/useThreadListV2")
    >();
    expectTypeOf<typeof import("./ComposerAttachmentButton")>().toEqualTypeOf<
      typeof import("../../../features/threads/ComposerAttachmentButton")
    >();
    expectTypeOf<typeof import("./enrichedLinkPresentation")>().toEqualTypeOf<
      typeof import("../../../lib/enrichedLinkPresentation")
    >();
    expectTypeOf<typeof import("./modelOptions")>().toEqualTypeOf<
      typeof import("../../../lib/modelOptions")
    >();
    expectTypeOf<typeof import("./Dialog")>().toEqualTypeOf<
      typeof import("../../../components/ui/Dialog")
    >();
    expectTypeOf<typeof import("./FilePreviewGallery")>().toEqualTypeOf<
      typeof import("../../../components/ui/FilePreviewGallery")
    >();
    expectTypeOf<typeof import("./attachmentDownload")>().toEqualTypeOf<
      typeof import("../../../lib/attachmentDownload")
    >();
    expectTypeOf<typeof import("./composerImages")>().toEqualTypeOf<
      typeof import("../../../lib/composerImages")
    >();
    expectTypeOf<typeof import("./expo-image-picker")>().toEqualTypeOf<
      typeof import("expo-image-picker")
    >();
    expectTypeOf<typeof import("./expo-splash-screen")>().toEqualTypeOf<
      typeof import("expo-splash-screen")
    >();
    expectTypeOf<typeof import("./home-launch-splash")>().toEqualTypeOf<
      typeof import("../../../features/home/home-launch-splash")
    >();
    expectTypeOf<typeof import("./App")>().toEqualTypeOf<typeof import("../../../App")>();
    // The package's namespace isn't ours by identity, so: the same names, and the view we wrap.
    expectTypeOf<keyof typeof import("./react-native-enriched-markdown")>().toEqualTypeOf<
      keyof typeof import("react-native-enriched-markdown")
    >();
    expectTypeOf<
      typeof import("./react-native-enriched-markdown").EnrichedMarkdownText
    >().toEqualTypeOf<typeof import("react-native-enriched-markdown").EnrichedMarkdownText>();
    expectTypeOf<keyof typeof import("./legendapp-list-keyboard")>().toEqualTypeOf<
      keyof typeof import("@legendapp/list/keyboard")
    >();
    expectTypeOf<
      typeof import("./legendapp-list-keyboard").KeyboardAwareLegendList
    >().toEqualTypeOf<typeof import("@legendapp/list/keyboard").KeyboardAwareLegendList>();
  });

  it("upstream's views still import what we replace from the substituted module", () => {
    for (const { importers } of Object.values(CASES)) {
      for (const [importer, [specifier, names]] of Object.entries(importers)) {
        const source = NodeFS.readFileSync(fromRepo(importer), "utf8");
        expect(importedNames(source, specifier), importer).toEqual(
          expect.arrayContaining([...names]),
        );
      }
    }
  });

  it("the app: Metro's resolver hands upstream's views the substitutes", async () => {
    // The config Metro runs, uniwind's resolver and all. Metro's own resolver
    // (stubbed here) finds upstream's module; ours swaps it for the substitute.
    const require = NodeModule.createRequire(import.meta.url);
    const config = (await require(NodePath.join(phoneRoot, "metro.config.js"))) as {
      readonly resolver: { readonly resolveRequest: ResolveRequest };
    };
    const resolveRequest = config.resolver.resolveRequest;
    for (const { key, specifier, importer, upstream, substitute } of expectations) {
      const metroResolves: ResolveRequest = (_context, moduleName) =>
        moduleName === specifier ? { type: "sourceFile", filePath: upstream } : { type: "empty" };
      const resolve = (origin: string) =>
        resolveRequest(
          { originModulePath: origin, resolveRequest: metroResolves },
          specifier,
          "ios",
        );
      expect(resolve(importer).filePath, key).toBe(substitute);
      // Our own folder gets upstream's module, so a substitute can wrap it.
      expect(resolve(NodePath.join(here, "favicon.ts")).filePath, key).toBe(upstream);
    }
    for (const { name, importer, substitute } of packageExpectations) {
      const thePackage = NodePath.join(phoneRoot, "node_modules", name, "index.js");
      const metroResolves: ResolveRequest = () => ({ type: "sourceFile", filePath: thePackage });
      const resolve = (origin: string) =>
        resolveRequest({ originModulePath: origin, resolveRequest: metroResolves }, name, "ios");
      expect(resolve(importer).filePath, name).toBe(substitute);
      expect(resolve(substitute).filePath, name).toBe(thePackage);
      expect(resolve(insidePackage).filePath, name).toBe(thePackage);
    }
  });

  it("the tests: the phone's test config resolves upstream's imports to the substitutes", async () => {
    const config = phoneTestConfig as UserConfig;
    const names = (config.plugins ?? []).flat().map((plugin) => (plugin as Plugin)?.name);
    expect(names).toContain("stemcells:substitute-upstream-modules");
    const projects = (config.test?.projects ?? []) as ReadonlyArray<{ extends?: unknown }>;
    expect(projects.length).toBeGreaterThan(0);
    for (const project of projects) expect(project.extends).toBe(true);

    const server = await createServer({
      ...config,
      configFile: false,
      root: phoneRoot,
      logLevel: "silent",
      server: { middlewareMode: true, hmr: false, ws: false },
      optimizeDeps: { noDiscovery: true, include: [] },
    });
    try {
      const container = server.environments.client.pluginContainer;
      for (const {
        key,
        specifier,
        specifierFromOurs,
        importer,
        upstream,
        substitute,
      } of expectations) {
        expect((await container.resolveId(specifier, importer))?.id, key).toBe(substitute);
        const ours = NodePath.join(here, "favicon.ts");
        expect((await container.resolveId(specifierFromOurs, ours))?.id, key).toBe(upstream);
        // Upstream's own test of the module runs upstream's.
        const module = upstream.replace(/\.[^./]+$/, "");
        const fromOwnTest = await container.resolveId(
          `./${NodePath.basename(module)}`,
          `${module}.test.ts`,
        );
        expect(fromOwnTest?.id, key).toBe(upstream);
      }
      for (const { name, importer, substitute } of packageExpectations) {
        expect((await container.resolveId(name, importer))?.id, name).toBe(substitute);
        const fromOurs = (await container.resolveId(name, substitute))?.id;
        expect(fromOurs, name).toContain(`${NodePath.sep}node_modules${NodePath.sep}`);
        const fromPackage = (await container.resolveId(name, insidePackage))?.id;
        expect(fromPackage, name).toContain(`${NodePath.sep}node_modules${NodePath.sep}`);
      }
    } finally {
      await server.close();
    }
  });

  it("Copy Cell copies the Cell's name and its own link, never one through T3's hosted app", () => {
    const ref = { environmentId: EnvironmentId.make("env-1"), threadId: ThreadId.make("thread-1") };
    expect(OurThreadReference.threadChipCopyTarget(ref, "Fix the login")).toMatchObject({
      value: "[Fix the login](t3-thread://v2/env-1/thread-1)",
      failureTitle: "Failed to copy Cell",
    });
    expect(OurThreadLinks.hostedThreadLink(ref)).toBe("<t3-thread://v2/env-1/thread-1>");
  });
});
