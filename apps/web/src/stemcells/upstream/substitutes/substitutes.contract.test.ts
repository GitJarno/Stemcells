// oxlint-disable effecttsgo/node-builtin-import -- reads upstream's files and builds the app.
import * as NodeFS from "node:fs";
import * as NodePath from "node:path";
import * as NodeURL from "node:url";

import * as UpstreamHostPressureDismissals from "@t3tools/client-runtime/host-pressure-dismissals";
import * as UpstreamUpdateNotice from "@t3tools/client-runtime/providerUpdateRequiredModels";
import * as UpstreamSubagentDisplay from "@t3tools/client-runtime/state/subagent-display";
import * as UpstreamSubagentRuntime from "@t3tools/client-runtime/state/subagentRuntime";
import * as UpstreamThreadExecution from "@t3tools/client-runtime/state/thread-execution";
import * as UpstreamThreads from "@t3tools/client-runtime/state/threads";
import * as UpstreamT3ToolSummary from "@t3tools/client-runtime/t3ToolSummary";
import * as UpstreamThreadReference from "@t3tools/client-runtime/thread-reference";
import { resolveWorkEntryToolPresentation } from "@t3tools/client-runtime/work-log/presentation";
import * as UpstreamFavicon from "@t3tools/shared/favicon";
import * as UpstreamT3McpTools from "@t3tools/shared/t3McpToolPresentation";
import * as UpstreamThemePalettes from "@t3tools/shared/themePalettes";
import * as UpstreamThreadLinks from "@t3tools/shared/threadLinks";
import { build, createServer, type ConfigEnv, type Plugin, type UserConfig } from "vite-plus";
import { describe, expect, it, vi } from "vite-plus/test";

import webConfig from "../../../../vite.config";
import * as UpstreamBrowserSurfaceSlot from "../../../browser/BrowserSurfaceSlot";
import * as UpstreamStarPrompt from "../../../components/GitHubStarPrompt";
import * as UpstreamBranchToolbar from "../../../components/BranchToolbar";
import * as UpstreamSidebar from "../../../components/Sidebar";
import * as UpstreamHostedBrowserWebview from "../../../browser/HostedBrowserWebview";
import * as UpstreamComposerPromptEditor from "../../../components/ComposerPromptEditorTiptap";
import * as UpstreamChatComposer from "../../../components/chat/ChatComposer";
import * as UpstreamComposerStashBadge from "../../../components/chat/ComposerStashBadge";
import * as UpstreamRightPanelSheet from "../../../components/RightPanelSheet";
import * as UpstreamRightPanelTabs from "../../../components/RightPanelTabs";
import * as UpstreamT3Wordmark from "../../../components/T3Wordmark";
import * as UpstreamT3AppIcon from "../../../components/T3AppIcon";
import * as UpstreamDesktopUpdateLogic from "../../../components/desktopUpdate.logic";
import * as UpstreamDesktopUpdateStatusIcon from "../../../components/sidebar/DesktopUpdateStatusIcon";
import * as UpstreamUpdateTrackSwitchDialog from "../../../components/settings/UpdateTrackSwitchDialog";
import * as UpstreamNpmRelease from "../../../state/npmRelease";
import * as UpstreamThreadContextChip from "../../../components/ThreadContextChip";
import * as UpstreamChatMarkdown from "../../../components/ChatMarkdown";
import * as UpstreamThreadNotificationCoordinator from "../../../components/ThreadNotificationCoordinator";
import * as UpstreamThreadTerminalDrawer from "../../../components/ThreadTerminalDrawer";
import * as UpstreamThreadPreviewMiniPlayer from "../../../components/preview/ThreadPreviewMiniPlayer";
import * as UpstreamUsageLimitsPooled from "../../../components/usage/UsageLimitsPooled";
import * as UpstreamUsageProviders from "../../../components/usage/usageProviders";
import * as UpstreamThreadDetailsUsage from "../../../components/chat/ThreadDetailsUsage";
import * as UpstreamSettingsSearch from "../../../components/settings/settingsSearch";
import * as UpstreamStorageSettings from "../../../components/settings/StorageSettings";
import * as UpstreamDraftHeroHeadline from "../../../components/chat/DraftHeroHeadline";
import * as UpstreamCommandPaletteLogic from "../../../components/CommandPalette.logic";
import * as UpstreamWelcomePageLogic from "../../../onboarding/welcomePage.logic";
import * as UpstreamDraftHeroProjectHeading from "../../../components/chat/DraftHeroProjectHeading";
import * as UpstreamTimelineLogic from "../../../components/chat/MessagesTimeline.logic";
import * as UpstreamProviderInstanceIcon from "../../../components/chat/ProviderInstanceIcon";
import * as UpstreamProviderModelPicker from "../../../components/chat/ProviderModelPicker";
import * as UpstreamModelPickerContent from "../../../components/chat/ModelPickerContent";
import * as UpstreamComposerModelEffort from "../../../components/chat/ComposerModelEffort";
import * as UpstreamProviderSubagentBar from "../../../components/chat/ProviderSubagentBar";
import * as UpstreamTimelineSystemDivider from "../../../components/chat/TimelineSystemDivider";
import * as UpstreamTimelineOverlays from "../../../components/chat/TimelineOverlays";
import * as UpstreamUsageLimitRecoveryBanner from "../../../components/chat/UsageLimitRecoveryBanner";
import * as UpstreamProviderIconUtils from "../../../components/chat/providerIconUtils";
import * as UpstreamPanelInlineSize from "../../../hooks/usePreviewPanelInlineSize";
import * as UpstreamOpenSurfaceInMainView from "../../../hooks/useOpenSurfaceInMainView";
import * as UpstreamSideThreadTrigger from "../../../hooks/useSideThreadTrigger";
import * as UpstreamChatThreadActions from "../../../lib/chatThreadActions";
import * as UpstreamMoveDraftToProject from "../../../lib/moveDraftToProject";
import * as UpstreamSideChatPane from "../../../lib/sideChatPane";
import * as UpstreamVisibleAnimation from "../../../lib/visibleAnimation";
import * as UpstreamUseChatShortcuts from "../../../components/chat/useChatShortcuts";
import * as UpstreamUseSideChat from "../../../components/chat/useSideChat";
import * as UpstreamOpenInPicker from "../../../components/chat/OpenInPicker";
import * as UpstreamPasteToFocusComposer from "../../../components/chat/usePasteToFocusComposer";
import * as UpstreamSideThreadPane from "../../../components/chat/SideThreadPane";
import * as UpstreamMarkdownCodeBlock from "../../../components/chat/MarkdownCodeBlock";
import * as UpstreamThreadActions from "../../../hooks/useThreadActions";
import * as UpstreamMessagesTimeline from "../../../components/chat/MessagesTimeline";
import * as UpstreamAssistantRows from "../../../components/chat/TimelineAssistantRows";
import * as UpstreamUserMessageRow from "../../../components/chat/TimelineUserMessageRow";
import * as UpstreamWorkEntryRow from "../../../components/chat/TimelineWorkEntryRow";
import * as UpstreamWorkspaceFileDrop from "../../../components/chat/workspaceFileDrop";
import * as UpstreamMediaActions from "../../../components/media/MediaActions";
import * as UpstreamComposerContextPresentation from "../../../components/composerContextPresentation";
import * as UpstreamUserMessageContextChips from "../../../components/chat/UserMessageContextChips";
import * as UpstreamThreadActionMenuLogic from "../../../components/threadActionMenu.logic";
import * as UpstreamExpandedImageDialog from "../../../components/chat/ExpandedImageDialog";
import * as OurBranchToolbar from "./BranchToolbar";
import * as OurSidebar from "./Sidebar";
import * as OurBrowserSurfaceSlot from "./BrowserSurfaceSlot";
import * as OurHostedBrowserWebview from "./HostedBrowserWebview";
import * as OurChatComposer from "./ChatComposer";
import * as OurChatThreadActions from "./chatThreadActions";
import * as OurMoveDraftToProject from "./moveDraftToProject";
import * as OurComposerPromptEditor from "./ComposerPromptEditorTiptap";
import * as OurComposerStashBadge from "./ComposerStashBadge";
import * as OurThreadDetailsUsage from "./ThreadDetailsUsage";
import * as OurDraftHeroHeadline from "./DraftHeroHeadline";
import * as OurCommandPaletteLogic from "./CommandPalette.logic";
import * as OurWelcomePageLogic from "./welcomePage.logic";
import * as OurDraftHeroProjectHeading from "./DraftHeroProjectHeading";
import * as OurProviderInstanceIcon from "./ProviderInstanceIcon";
import * as OurProviderModelPicker from "./ProviderModelPicker";
import * as OurModelPickerContent from "./ModelPickerContent";
import * as OurComposerModelEffort from "./ComposerModelEffort";
import * as OurFavicon from "./favicon";
import * as OurHostPressureDismissals from "./hostPressureDismissals";
import * as OurStarPrompt from "./GitHubStarPrompt";
import * as OurTimelineLogic from "./MessagesTimeline.logic";
import {
  SCOPED_SUBSTITUTES,
  SUBSTITUTES,
  substituteUpstreamModules,
  UPSTREAM_TESTS_OF_UPSTREAM,
} from "./plugin";
import * as OurProviderIconUtils from "./providerIconUtils";
import * as OurProviderSubagentBar from "./ProviderSubagentBar";
import * as OurUpdateNotice from "./providerUpdateRequiredModels";
import * as OurRightPanelSheet from "./RightPanelSheet";
import * as OurRightPanelTabs from "./RightPanelTabs";
import * as OurSettingsSearch from "./settingsSearch";
import * as OurStorageSettings from "./StorageSettings";
import * as OurSubagentDisplay from "./subagentDisplay";
import * as OurSubagentRuntime from "./subagentRuntime";
import * as OurThreadExecution from "./threadExecution";
import * as OurThreads from "./threads";
import * as OurT3McpTools from "./t3McpToolPresentation";
import * as OurT3ToolSummary from "./t3ToolSummary";
import * as OurT3Wordmark from "./T3Wordmark";
import * as OurT3AppIcon from "./T3AppIcon";
import * as OurDesktopUpdateLogic from "./desktopUpdate.logic";
import * as OurDesktopUpdateStatusIcon from "./DesktopUpdateStatusIcon";
import * as OurUpdateTrackSwitchDialog from "./UpdateTrackSwitchDialog";
import * as OurNpmRelease from "./npmRelease";
import * as OurThemePalettes from "./themePalettes";
import * as OurThreadContextChip from "./ThreadContextChip";
import * as OurChatMarkdown from "./ChatMarkdown";
import * as OurThreadNotificationCoordinator from "./ThreadNotificationCoordinator";
import * as OurThreadTerminalDrawer from "./ThreadTerminalDrawer";
import * as OurThreadPreviewMiniPlayer from "./ThreadPreviewMiniPlayer";
import * as OurTimelineSystemDivider from "./TimelineSystemDivider";
import * as OurTimelineOverlays from "./TimelineOverlays";
import * as OurUsageLimitRecoveryBanner from "./UsageLimitRecoveryBanner";
import * as OurPanelInlineSize from "./usePreviewPanelInlineSize";
import * as OurUsageProviders from "./usageProviders";
import * as OurUsageLimitsPooled from "./UsageLimitsPooled";
import * as OurVisibleAnimation from "./visibleAnimation";
import * as OurUseChatShortcuts from "./useChatShortcuts";
import * as OurOpenInPicker from "./OpenInPicker";
import * as OurPasteToFocusComposer from "./usePasteToFocusComposer";
import * as OurSideThreadPane from "./SideThreadPane";
import * as OurSideChatPane from "./sideChatPane";
import * as OurOpenSurfaceInMainView from "./useOpenSurfaceInMainView";
import * as OurSideThreadTrigger from "./useSideThreadTrigger";
import * as OurUseSideChat from "./useSideChat";
import * as OurMarkdownCodeBlock from "./MarkdownCodeBlock";
import * as OurThreadActions from "./useThreadActions";
import * as OurMessagesTimeline from "./MessagesTimeline";
import * as OurAssistantRows from "./TimelineAssistantRows";
import * as OurUserMessageRow from "./TimelineUserMessageRow";
import * as OurWorkEntryRow from "./TimelineWorkEntryRow";
import * as OurWorkspaceFileDrop from "./workspaceFileDrop";
import * as OurMediaActions from "./MediaActions";
import * as OurComposerContextPresentation from "./composerContextPresentation";
import * as OurUserMessageContextChips from "./UserMessageContextChips";
import * as OurThreadActionMenuLogic from "./threadActionMenu.logic";
import * as OurExpandedImageDialog from "./ExpandedImageDialog";
import * as OurThreadLinks from "./threadLinks";
import * as OurThreadReference from "./threadReference";

// Upstream's timeline loads the diff worker, which only a browser can start;
// these tests read its module's exports, never draw it.
vi.mock("@pierre/diffs/worker/worker.js?worker", () => ({ default: function DiffWorker() {} }));

/**
 * Contract: every web build hands upstream's code our substitute for each module in
 * `SUBSTITUTES`, and each still exports what its upstream module does. If this fails after a
 * sync, upstream's views went quietly back to upstream's module (favicons fetched, vendor words
 * in model names), or a substitute lacks a name upstream now exports.
 */

const here = NodePath.dirname(NodeURL.fileURLToPath(import.meta.url));
const repoRoot = NodePath.resolve(here, "../../../../../..");
const webRoot = NodePath.join(repoRoot, "apps/web");
const fromRepo = (file: string) => NodePath.join(repoRoot, file);

/**
 * The same names, each taking what upstream's does. For components that may
 * render nothing where upstream's always renders: JSX doesn't read a
 * component's return type, so null is safe there.
 */
type RendersOrNothing<Module> = {
  [Name in keyof Module]: Module[Name] extends (...args: infer Args) => unknown
    ? (...args: Args) => unknown
    : Module[Name];
};

interface Case {
  readonly upstream: object;
  readonly substitute: object;
  /**
   * Upstream files that import the module: the specifier each imports it by,
   * and the names it must keep taking from there.
   */
  readonly importers: Readonly<Record<string, readonly [string, ReadonlyArray<string>]>>;
  /** Why the server must keep upstream's module, when it imports it too. */
  readonly serverKeepsUpstream?: string;
}

const CASES: Readonly<Record<string, Case>> = {
  "apps/web/src/components/settings/StorageSettings.tsx": {
    upstream: UpstreamStorageSettings,
    substitute: OurStorageSettings satisfies typeof UpstreamStorageSettings,
    importers: {
      "apps/web/src/components/settings/WorktreesSettings.tsx": [
        "./StorageSettings",
        ["WorktreeCleanupSection", "WorktreesDirectoryRow"],
      ],
      "apps/web/src/components/settings/SettingsPanels.tsx": [
        "./StorageSettings",
        ["StorageCleanupSections"],
      ],
    },
  },
  "apps/web/src/components/GitHubStarPrompt.tsx": {
    upstream: UpstreamStarPrompt,
    substitute: OurStarPrompt satisfies typeof UpstreamStarPrompt,
    importers: {
      "apps/web/src/components/chat/useComposerSend.ts": [
        "../GitHubStarPrompt",
        ["recordPromptSent"],
      ],
      "apps/web/src/appInit.tsx": ["./components/GitHubStarPrompt", ["startGitHubStarPromptSync"]],
    },
  },
  "packages/shared/src/favicon.ts": {
    upstream: UpstreamFavicon,
    substitute: OurFavicon satisfies typeof UpstreamFavicon,
    importers: {
      "apps/web/src/components/chat/MarkdownExternalLink.tsx": [
        "@t3tools/shared/favicon",
        ["faviconUrlForOrigin"],
      ],
      "apps/web/src/components/chat/TimelineToolActivityIcon.tsx": [
        "@t3tools/shared/favicon",
        ["toolActivityFaviconUrl"],
      ],
    },
  },
  "packages/client-runtime/src/providerUpdateRequiredModels.ts": {
    upstream: UpstreamUpdateNotice,
    substitute: OurUpdateNotice satisfies typeof UpstreamUpdateNotice,
    importers: {
      "apps/web/src/components/chat/ModelPickerContent.tsx": [
        "@t3tools/client-runtime/providerUpdateRequiredModels",
        ["formatProviderUpdateRequiredNotice"],
      ],
    },
  },
  "packages/client-runtime/src/state/subagentDisplay.ts": {
    upstream: UpstreamSubagentDisplay,
    substitute: OurSubagentDisplay satisfies typeof UpstreamSubagentDisplay,
    importers: {
      "apps/web/src/components/chat/SubagentTooltipContent.tsx": [
        "@t3tools/client-runtime/state/subagent-display",
        ["resolveSubagentMetadata"],
      ],
      "apps/web/src/components/chat/V2LifecycleRow.tsx": [
        "@t3tools/client-runtime/state/subagent-display",
        ["formatSubagentDisplayTitle"],
      ],
    },
  },
  "apps/web/src/components/chat/providerIconUtils.ts": {
    upstream: UpstreamProviderIconUtils,
    substitute: OurProviderIconUtils satisfies typeof UpstreamProviderIconUtils,
    importers: {
      "apps/web/src/components/ChatView.tsx": [
        "./chat/providerIconUtils",
        ["getTriggerDisplayModelName"],
      ],
      "apps/web/src/components/sidebar/SidebarThreadRow.tsx": [
        "../chat/providerIconUtils",
        ["getTriggerDisplayModelName"],
      ],
      "apps/web/src/components/chat/ModelListRow.tsx": [
        "./providerIconUtils",
        ["getDisplayModelName"],
      ],
      "apps/web/src/components/chat/ProviderModelPicker.tsx": [
        "./providerIconUtils",
        ["getDisplayModelName", "getTriggerDisplayModelName"],
      ],
      "apps/web/src/components/chat/V2LifecycleRow.tsx": [
        "./providerIconUtils",
        ["getTriggerDisplayModelName"],
      ],
    },
  },
  "apps/web/src/components/chat/ProviderSubagentBar.tsx": {
    upstream: UpstreamProviderSubagentBar,
    substitute: OurProviderSubagentBar satisfies typeof UpstreamProviderSubagentBar,
    importers: {
      "apps/web/src/components/ChatView.tsx": [
        "./chat/ProviderSubagentBar",
        ["ProviderSubagentBar"],
      ],
    },
  },
  "apps/web/src/components/chat/TimelineSystemDivider.tsx": {
    upstream: UpstreamTimelineSystemDivider,
    substitute: OurTimelineSystemDivider satisfies typeof UpstreamTimelineSystemDivider,
    importers: {
      "apps/web/src/components/chat/MessagesTimeline.tsx": [
        "./TimelineSystemDivider",
        ["TimelineSystemDivider"],
      ],
    },
  },
  "packages/client-runtime/src/state/threadExecution.ts": {
    upstream: UpstreamThreadExecution,
    substitute: OurThreadExecution satisfies typeof UpstreamThreadExecution,
    importers: {
      // The background-work line at a chat's end.
      "apps/web/src/components/chat/ThreadActivityBanners.tsx": [
        "@t3tools/client-runtime/state/thread-execution",
        ["presentPendingBackgroundWork"],
      ],
    },
  },
  "packages/client-runtime/src/state/threads.ts": {
    upstream: UpstreamThreads,
    substitute: OurThreads satisfies typeof UpstreamThreads,
    importers: {
      // The line over Subcells waiting on the person.
      "apps/web/src/components/chat/ThreadActivityBanners.tsx": [
        "@t3tools/client-runtime/state/threads",
        ["childThreadInputsTitle"],
      ],
    },
  },
  "packages/client-runtime/src/state/subagentRuntime.ts": {
    upstream: UpstreamSubagentRuntime,
    substitute: OurSubagentRuntime satisfies typeof UpstreamSubagentRuntime,
    importers: {
      "apps/web/src/components/chat/WorkflowOpeningBlock.tsx": [
        "@t3tools/client-runtime/state/subagentRuntime",
        ["workflowOpeningHeadline"],
      ],
    },
  },
  "apps/web/src/components/chat/TimelineOverlays.tsx": {
    upstream: UpstreamTimelineOverlays,
    substitute: OurTimelineOverlays satisfies typeof UpstreamTimelineOverlays,
    importers: {
      // The summary on the button back to a chat's end.
      "apps/web/src/components/ChatView.tsx": ["./chat/TimelineOverlays", ["ScrollToEndButton"]],
    },
  },
  "apps/web/src/components/chat/ThreadDetailsUsage.tsx": {
    upstream: UpstreamThreadDetailsUsage,
    substitute: OurThreadDetailsUsage satisfies typeof UpstreamThreadDetailsUsage,
    importers: {
      "apps/web/src/components/chat/ThreadDetailsPanel.tsx": [
        "./ThreadDetailsUsage",
        ["ThreadDetailsContext"],
      ],
    },
  },
  "apps/web/src/components/RightPanelTabs.tsx": {
    upstream: UpstreamRightPanelTabs,
    substitute: OurRightPanelTabs satisfies RendersOrNothing<typeof UpstreamRightPanelTabs>,
    importers: {
      "apps/web/src/components/chat/ChatRightPanel.tsx": ["../RightPanelTabs", ["RightPanelTabs"]],
    },
  },
  "apps/web/src/components/RightPanelSheet.tsx": {
    upstream: UpstreamRightPanelSheet,
    substitute: OurRightPanelSheet satisfies RendersOrNothing<typeof UpstreamRightPanelSheet>,
    importers: {
      "apps/web/src/components/chat/ChatRightPanel.tsx": [
        "../RightPanelSheet",
        ["RightPanelSheet"],
      ],
    },
  },
  "apps/web/src/components/ChatMarkdown.tsx": {
    upstream: UpstreamChatMarkdown,
    substitute: OurChatMarkdown satisfies typeof UpstreamChatMarkdown,
    importers: {
      // Where a reply is drawn: Aski's settings in it, and its close-out as a card.
      "apps/web/src/components/chat/TimelineAssistantRows.tsx": ["../ChatMarkdown", []],
    },
  },
  "apps/web/src/components/chat/TimelineAssistantRows.tsx": {
    upstream: UpstreamAssistantRows,
    substitute: OurAssistantRows satisfies typeof UpstreamAssistantRows,
    importers: {
      // The timeline draws an assistant's reply through it.
      "apps/web/src/components/chat/MessagesTimeline.tsx": [
        "./TimelineAssistantRows",
        ["AssistantTimelineRow"],
      ],
    },
  },
  "apps/web/src/components/ThreadContextChip.tsx": {
    upstream: UpstreamThreadContextChip,
    substitute: OurThreadContextChip satisfies typeof UpstreamThreadContextChip,
    importers: {
      "apps/web/src/components/chat/MarkdownThreadLink.tsx": [
        "../ThreadContextChip",
        ["ThreadContextChip"],
      ],
      "apps/web/src/components/chat/UserMessageContextChips.tsx": [
        "../ThreadContextChip",
        ["ThreadContextChip"],
      ],
      "apps/web/src/components/composerContextPresentation.tsx": [
        "./ThreadContextChip",
        ["ThreadContextChip"],
      ],
    },
  },
  "apps/web/src/components/ThreadNotificationCoordinator.tsx": {
    upstream: UpstreamThreadNotificationCoordinator,
    substitute:
      OurThreadNotificationCoordinator satisfies typeof UpstreamThreadNotificationCoordinator,
    importers: {
      "apps/web/src/appInit.tsx": [
        "./components/ThreadNotificationCoordinator",
        ["startThreadNotifications"],
      ],
    },
  },
  "apps/web/src/hooks/usePreviewPanelInlineSize.ts": {
    upstream: UpstreamPanelInlineSize,
    substitute: OurPanelInlineSize satisfies typeof UpstreamPanelInlineSize,
    importers: {
      "apps/web/src/components/chat/ChatRightPanel.tsx": [
        "../../hooks/usePreviewPanelInlineSize",
        ["usePreviewPanelInlineSize"],
      ],
      "apps/web/src/components/preview/PreviewPanelShell.tsx": [
        "~/hooks/usePreviewPanelInlineSize",
        ["usePreviewPanelInlineSize"],
      ],
    },
  },
  "apps/web/src/browser/BrowserSurfaceSlot.tsx": {
    upstream: UpstreamBrowserSurfaceSlot,
    substitute: OurBrowserSurfaceSlot satisfies RendersOrNothing<typeof UpstreamBrowserSurfaceSlot>,
    importers: {
      "apps/web/src/components/preview/PreviewView.tsx": [
        "~/browser/BrowserSurfaceSlot",
        ["BrowserSurfaceSlot"],
      ],
      "apps/web/src/components/preview/ThreadPreviewMiniPlayer.tsx": [
        "~/browser/BrowserSurfaceSlot",
        ["BrowserSurfaceSlot"],
      ],
    },
  },
  "apps/web/src/components/preview/ThreadPreviewMiniPlayer.tsx": {
    upstream: UpstreamThreadPreviewMiniPlayer,
    substitute: OurThreadPreviewMiniPlayer satisfies RendersOrNothing<
      typeof UpstreamThreadPreviewMiniPlayer
    >,
    importers: {
      // Lazy-imported by the host (`import("./ThreadPreviewMiniPlayer")`).
      "apps/web/src/components/preview/ThreadPreviewMiniPlayerHost.tsx": [
        "./ThreadPreviewMiniPlayer",
        [],
      ],
    },
  },
  "apps/web/src/browser/HostedBrowserWebview.tsx": {
    upstream: UpstreamHostedBrowserWebview,
    substitute: OurHostedBrowserWebview satisfies RendersOrNothing<
      typeof UpstreamHostedBrowserWebview
    >,
    importers: {
      "apps/web/src/browser/ElectronBrowserHost.tsx": [
        "./HostedBrowserWebview",
        ["HostedBrowserWebview"],
      ],
    },
  },
  "apps/web/src/components/ComposerPromptEditorTiptap.tsx": {
    upstream: UpstreamComposerPromptEditor,
    substitute: OurComposerPromptEditor satisfies RendersOrNothing<
      typeof UpstreamComposerPromptEditor
    >,
    importers: {
      "apps/web/src/components/chat/ChatComposer.tsx": [
        "../ComposerPromptEditorTiptap",
        ["ComposerPromptEditorTiptap"],
      ],
      "apps/web/src/components/settings/SettingsFontPreviews.tsx": [
        "../ComposerPromptEditorTiptap",
        ["ComposerPromptEditorTiptap"],
      ],
    },
  },
  "apps/web/src/components/BranchToolbar.tsx": {
    upstream: UpstreamBranchToolbar,
    substitute: OurBranchToolbar satisfies RendersOrNothing<typeof UpstreamBranchToolbar>,
    importers: {
      "apps/web/src/components/ChatView.tsx": ["./BranchToolbar", ["BranchToolbar"]],
      "apps/web/src/components/chat/ThreadDetailsPanel.tsx": [
        "../BranchToolbar",
        ["BranchToolbar"],
      ],
    },
  },
  "apps/web/src/components/Sidebar.tsx": {
    upstream: UpstreamSidebar,
    substitute: OurSidebar satisfies RendersOrNothing<typeof UpstreamSidebar>,
    importers: {
      "apps/web/src/components/AppSidebarLayout.tsx": ["./Sidebar", ["default"]],
    },
  },
  "apps/web/src/components/settings/settingsSearch.ts": {
    upstream: UpstreamSettingsSearch,
    substitute: OurSettingsSearch satisfies typeof UpstreamSettingsSearch,
    importers: {
      // The palette matches the list below itself, so it skips what that list does.
      "apps/web/src/components/CommandPaletteSettingsItems.tsx": [
        "./settings/settingsSearch",
        ["settingsForThisPlatform"],
      ],
      "apps/web/src/components/settings/SettingsSidebarNav.tsx": [
        "./settingsSearch",
        ["searchSettings"],
      ],
      // The list the palette and Settings' search search in.
      "apps/web/src/components/settings/useAvailableSettingsSearchItems.ts": [
        "./settingsSearch",
        ["filterAvailableSettingsSearchItems"],
      ],
      // Its rows' anchors: the privacy row is hidden through its own.
      "apps/web/src/components/settings/SettingsPanels.tsx": [
        "./settingsSearch",
        ["useSearchableSetting"],
      ],
    },
  },
  "apps/web/src/components/chat/ChatComposer.tsx": {
    upstream: UpstreamChatComposer,
    substitute: OurChatComposer satisfies RendersOrNothing<typeof UpstreamChatComposer>,
    importers: {
      "apps/web/src/components/ChatView.tsx": ["./chat/ChatComposer", ["ChatComposer"]],
    },
  },
  "apps/web/src/components/chat/DraftHeroHeadline.tsx": {
    upstream: UpstreamDraftHeroHeadline,
    substitute: OurDraftHeroHeadline satisfies RendersOrNothing<typeof UpstreamDraftHeroHeadline>,
    importers: {
      "apps/web/src/components/ChatView.tsx": ["./chat/DraftHeroHeadline", ["DraftHeroHeadline"]],
    },
  },
  "apps/web/src/components/chat/DraftHeroProjectHeading.tsx": {
    upstream: UpstreamDraftHeroProjectHeading,
    substitute: OurDraftHeroProjectHeading satisfies RendersOrNothing<
      typeof UpstreamDraftHeroProjectHeading
    >,
    importers: {
      "apps/web/src/components/chat/DraftHeroHeadline.tsx": [
        "./DraftHeroProjectHeading",
        ["DraftHeroProjectHeading"],
      ],
    },
  },
  "apps/web/src/components/CommandPalette.logic.ts": {
    upstream: UpstreamCommandPaletteLogic,
    substitute: OurCommandPaletteLogic satisfies typeof UpstreamCommandPaletteLogic,
    importers: {
      "apps/web/src/components/CommandPalette.tsx": ["./CommandPalette.logic", ["buildRootGroups"]],
    },
  },
  "apps/web/src/components/T3Wordmark.tsx": {
    upstream: UpstreamT3Wordmark,
    substitute: OurT3Wordmark satisfies typeof UpstreamT3Wordmark,
    importers: {
      "apps/web/src/components/chat/TimelineToolActivityIcon.tsx": [
        "../T3Wordmark",
        ["T3Wordmark"],
      ],
      "apps/web/src/components/chat/V2LifecycleRow.tsx": ["../T3Wordmark", ["T3Wordmark"]],
    },
  },
  "apps/web/src/components/T3AppIcon.tsx": {
    upstream: UpstreamT3AppIcon,
    substitute: OurT3AppIcon satisfies RendersOrNothing<typeof UpstreamT3AppIcon>,
    importers: {
      "apps/web/src/components/SourceControlAppAccessNotice.tsx": ["./T3AppIcon", ["T3AppIcon"]],
      "apps/web/src/components/settings/SourceControlAppSignInSettings.tsx": [
        "~/components/T3AppIcon",
        ["T3AppIcon"],
      ],
    },
  },
  "apps/web/src/components/desktopUpdate.logic.ts": {
    upstream: UpstreamDesktopUpdateLogic,
    substitute: OurDesktopUpdateLogic satisfies typeof UpstreamDesktopUpdateLogic,
    importers: {
      "apps/web/src/components/sidebar/SidebarUpdateReleaseNotes.tsx": [
        "../desktopUpdate.logic",
        ["getDesktopUpdateReleaseHistoryUrl", "getDesktopUpdateReleaseUrl"],
      ],
      "apps/web/src/components/desktopUpdate.toast.tsx": [
        "./desktopUpdate.logic",
        ["getDesktopUpdateReleaseUrl"],
      ],
    },
  },
  "apps/web/src/components/sidebar/DesktopUpdateStatusIcon.tsx": {
    upstream: UpstreamDesktopUpdateStatusIcon,
    substitute: OurDesktopUpdateStatusIcon satisfies typeof UpstreamDesktopUpdateStatusIcon,
    importers: {
      "apps/web/src/components/sidebar/SidebarUpdatePill.tsx": [
        "./DesktopUpdateStatusIcon",
        ["DesktopUpdateStatusIcon"],
      ],
    },
  },
  "apps/web/src/components/settings/UpdateTrackSwitchDialog.tsx": {
    upstream: UpstreamUpdateTrackSwitchDialog,
    substitute: OurUpdateTrackSwitchDialog satisfies typeof UpstreamUpdateTrackSwitchDialog,
    importers: {
      "apps/web/src/components/settings/SettingsPanels.tsx": [
        "./UpdateTrackSwitchDialog",
        ["UpdateTrackSwitchDialog"],
      ],
    },
  },
  "apps/web/src/state/npmRelease.ts": {
    upstream: UpstreamNpmRelease,
    substitute: OurNpmRelease satisfies typeof UpstreamNpmRelease,
    importers: {
      "apps/web/src/components/sidebar/useUpdateEverything.ts": [
        "~/state/npmRelease",
        ["npmReleaseAtom"],
      ],
    },
  },
  "apps/web/src/lib/chatThreadActions.ts": {
    upstream: UpstreamChatThreadActions,
    substitute: OurChatThreadActions satisfies typeof UpstreamChatThreadActions,
    importers: {
      "apps/web/src/hooks/useHandleNewThread.ts": [
        "../lib/chatThreadActions",
        ["resolveNewThreadModelSelectionOverride"],
      ],
      "apps/web/src/components/CommandPalette.tsx": [
        "../lib/chatThreadActions",
        ["resolveThreadActionProjectRef", "startNewThreadFromContext"],
      ],
      "apps/web/src/components/Sidebar.tsx": [
        "../lib/chatThreadActions",
        ["startNewThreadFromContext"],
      ],
      "apps/web/src/shortcuts/chatRouteCommands.ts": [
        "../lib/chatThreadActions",
        ["startNewThreadFromContext"],
      ],
      "apps/web/src/components/desktop/SnapShotCoordinator.tsx": [
        "../../lib/chatThreadActions",
        ["resolveThreadActionProjectRef"],
      ],
    },
  },
  "apps/web/src/lib/moveDraftToProject.ts": {
    upstream: UpstreamMoveDraftToProject,
    substitute: OurMoveDraftToProject satisfies typeof UpstreamMoveDraftToProject,
    importers: {
      "apps/web/src/components/chat/DraftHeroHeadline.tsx": [
        "~/lib/moveDraftToProject",
        ["moveDraftToProject"],
      ],
      "apps/web/src/components/CommandPalette.tsx": [
        "../lib/moveDraftToProject",
        ["moveDraftToProject"],
      ],
    },
  },
  "apps/web/src/onboarding/welcomePage.logic.ts": {
    upstream: UpstreamWelcomePageLogic,
    substitute: OurWelcomePageLogic satisfies typeof UpstreamWelcomePageLogic,
    importers: {
      "apps/web/src/components/onboarding/WelcomePage.tsx": [
        "../../onboarding/welcomePage.logic",
        ["groupWelcomeAgents"],
      ],
    },
  },
  "packages/shared/src/t3McpToolPresentation.ts": {
    upstream: UpstreamT3McpTools,
    substitute: OurT3McpTools satisfies typeof UpstreamT3McpTools,
    importers: {
      "apps/web/src/components/chat/MessagesTimeline.logic.ts": [
        "@t3tools/shared/t3McpToolPresentation",
        ["resolveT3McpToolDefinition"],
      ],
      "packages/client-runtime/src/work-log/presentation.ts": [
        "@t3tools/shared/t3McpToolPresentation",
        ["resolveT3McpToolDefinition"],
      ],
    },
    serverKeepsUpstream:
      "The server reads only the tools' ids (agent feedback, Antigravity's permission check), never the words ours changes.",
  },
  "packages/client-runtime/src/t3ToolSummary.ts": {
    upstream: UpstreamT3ToolSummary,
    substitute: OurT3ToolSummary satisfies typeof UpstreamT3ToolSummary,
    importers: {
      "packages/client-runtime/src/work-log/presentation.ts": [
        "@t3tools/client-runtime/t3ToolSummary",
        ["summarizeT3ToolCalls"],
      ],
    },
  },
  "packages/client-runtime/src/hostPressureDismissals.ts": {
    upstream: UpstreamHostPressureDismissals,
    substitute: OurHostPressureDismissals satisfies typeof UpstreamHostPressureDismissals,
    importers: {
      // The machine-load pill, in upstream's sidebar and in the Cells' column.
      "apps/web/src/components/sidebar/SidebarHostPressureWarning.tsx": [
        "@t3tools/client-runtime/host-pressure-dismissals",
        ["shownHostPressureKinds"],
      ],
    },
  },
  "apps/web/src/components/chat/MessagesTimeline.logic.ts": {
    upstream: UpstreamTimelineLogic,
    substitute: OurTimelineLogic satisfies typeof UpstreamTimelineLogic,
    importers: {
      "apps/web/src/components/chat/TimelineWorkEntryRow.tsx": [
        "./MessagesTimeline.logic",
        ["workEntryDisplayLabel"],
      ],
      // Upstream derives the transcript's rows in this hook now.
      "apps/web/src/components/chat/useTimelineRows.ts": [
        "./MessagesTimeline.logic",
        ["deriveMessagesTimelineRowsWithState"],
      ],
    },
  },
  "apps/web/src/components/chat/UsageLimitRecoveryBanner.tsx": {
    upstream: UpstreamUsageLimitRecoveryBanner,
    substitute: OurUsageLimitRecoveryBanner satisfies typeof UpstreamUsageLimitRecoveryBanner,
    importers: {
      "apps/web/src/components/ChatView.tsx": [
        "./chat/UsageLimitRecoveryBanner",
        ["useUsageLimitRecoveryBannerItem"],
      ],
    },
  },
  "apps/web/src/components/chat/ProviderModelPicker.tsx": {
    upstream: UpstreamProviderModelPicker,
    substitute: OurProviderModelPicker satisfies RendersOrNothing<
      typeof UpstreamProviderModelPicker
    >,
    importers: {
      "apps/web/src/components/chat/ComposerFooterControls.tsx": [
        "./ProviderModelPicker",
        ["ProviderModelPicker"],
      ],
      "apps/web/src/components/settings/SourceControlWritingSettings.tsx": [
        "../chat/ProviderModelPicker",
        ["ProviderModelPicker"],
      ],
      "apps/web/src/components/settings/SettingsPanels.tsx": [
        "../chat/ProviderModelPicker",
        ["ProviderModelPicker"],
      ],
      "apps/web/src/components/settings/ProjectDefaultsSettings.tsx": [
        "../chat/ProviderModelPicker",
        ["ProviderModelPicker"],
      ],
      "apps/web/src/components/settings/ScheduledTasksSettings.tsx": [
        "../chat/ProviderModelPicker",
        ["ProviderModelPicker"],
      ],
    },
  },
  "apps/web/src/components/chat/ModelPickerContent.tsx": {
    upstream: UpstreamModelPickerContent,
    substitute: OurModelPickerContent satisfies RendersOrNothing<typeof UpstreamModelPickerContent>,
    importers: {
      "apps/web/src/components/chat/ProviderModelPicker.tsx": [
        "./ModelPickerContent",
        ["ModelPickerContent"],
      ],
    },
  },
  "apps/web/src/components/chat/ComposerModelEffort.tsx": {
    upstream: UpstreamComposerModelEffort,
    substitute: OurComposerModelEffort satisfies RendersOrNothing<
      typeof UpstreamComposerModelEffort
    >,
    importers: {
      "apps/web/src/components/chat/ComposerControlsBar.tsx": [
        "./ComposerModelEffort",
        ["ComposerEffortColumn", "ComposerPickerFooter"],
      ],
    },
  },
  "apps/web/src/components/ThreadTerminalDrawer.tsx": {
    upstream: UpstreamThreadTerminalDrawer,
    substitute: OurThreadTerminalDrawer satisfies RendersOrNothing<
      typeof UpstreamThreadTerminalDrawer
    >,
    importers: {
      // The drawer is its default export (terminal.contract.test.ts).
      "apps/web/src/components/PersistentThreadTerminals.tsx": ["./ThreadTerminalDrawer", []],
      "apps/web/src/components/settings/ProviderAuthTerminal.tsx": [
        "../ThreadTerminalDrawer",
        ["terminalThemeFromApp"],
      ],
    },
  },
  "apps/web/src/components/chat/ComposerStashBadge.tsx": {
    upstream: UpstreamComposerStashBadge,
    substitute: OurComposerStashBadge satisfies RendersOrNothing<typeof UpstreamComposerStashBadge>,
    importers: {
      "apps/web/src/components/chat/ChatComposer.tsx": [
        "./ComposerStashBadge",
        ["ComposerStashBadge"],
      ],
    },
  },
  "apps/web/src/lib/visibleAnimation.ts": {
    upstream: UpstreamVisibleAnimation,
    substitute: OurVisibleAnimation satisfies typeof UpstreamVisibleAnimation,
    importers: {
      // The live rows: the one wave of light rides in on this.
      "apps/web/src/components/chat/MessagesTimeline.tsx": [
        "../../lib/visibleAnimation",
        ["observeVisibleAnimation"],
      ],
      "apps/web/src/components/chat/WorktreeSetupCard.tsx": [
        "~/lib/visibleAnimation",
        ["observeVisibleAnimation"],
      ],
      "apps/web/src/components/ui/spinner.tsx": [
        "~/lib/visibleAnimation",
        ["observeVisibleAnimation"],
      ],
      "apps/web/src/components/ui/refresh-icon.tsx": [
        "~/lib/visibleAnimation",
        ["observeVisibleAnimation"],
      ],
    },
  },
  "packages/shared/src/themePalettes.ts": {
    upstream: UpstreamThemePalettes,
    substitute: OurThemePalettes satisfies typeof UpstreamThemePalettes,
    importers: {
      "apps/web/src/themePalette.ts": [
        "@t3tools/shared/themePalettes",
        ["BUILT_IN_THEMES", "RESERVED_THEME_IDS"],
      ],
      "apps/web/src/components/CommandPaletteThemeItems.tsx": [
        "@t3tools/shared/themePalettes",
        ["BUILT_IN_THEMES"],
      ],
    },
    serverKeepsUpstream:
      "The server publishes Stemcells' theme for other clients, so the id the web reserves for its built-in must stay open to it.",
  },
  "apps/web/src/components/usage/usageProviders.ts": {
    upstream: UpstreamUsageProviders,
    substitute: OurUsageProviders satisfies typeof UpstreamUsageProviders,
    importers: {
      // The chart's lines and areas, the legend's dots, the models' bars.
      "apps/web/src/components/usage/UsageProviderChart.tsx": [
        "./usageProviders",
        ["PROVIDER_PRESENTATION"],
      ],
      "apps/web/src/components/usage/UsagePage.tsx": [
        "./usageProviders",
        ["PROVIDER_PRESENTATION"],
      ],
      // The plan bars, which the rail's plan rings take too.
      "apps/web/src/components/usage/UsageLimits.tsx": [
        "./usageProviders",
        ["PROVIDER_PRESENTATION"],
      ],
    },
  },
  "apps/web/src/components/usage/UsageLimitsPooled.tsx": {
    upstream: UpstreamUsageLimitsPooled,
    substitute: OurUsageLimitsPooled satisfies typeof UpstreamUsageLimitsPooled,
    importers: {
      // The Usage page's limits section.
      "apps/web/src/components/usage/UsageLimits.tsx": [
        "./UsageLimitsPooled",
        ["UsageLimitsPooled"],
      ],
    },
  },
  "apps/web/src/components/chat/useChatShortcuts.ts": {
    upstream: UpstreamUseChatShortcuts,
    substitute: OurUseChatShortcuts satisfies typeof UpstreamUseChatShortcuts,
    importers: {
      // Its window shortcuts and type-to-focus, gated by the window's input.
      "apps/web/src/components/ChatView.tsx": ["./chat/useChatShortcuts", ["useChatShortcuts"]],
    },
  },
  "apps/web/src/components/chat/OpenInPicker.tsx": {
    upstream: UpstreamOpenInPicker,
    substitute: OurOpenInPicker satisfies RendersOrNothing<typeof UpstreamOpenInPicker>,
    importers: {
      // The chat's details panel, where ChatView hands the open-in shortcut.
      "apps/web/src/components/chat/ThreadDetailsPanel.tsx": ["./OpenInPicker", ["OpenInPicker"]],
      // A file the workbench shows, which has the shortcut while it's open.
      "apps/web/src/components/files/FilePreviewPanel.tsx": [
        "~/components/chat/OpenInPicker",
        ["OpenInPicker"],
      ],
    },
  },
  "apps/web/src/components/chat/usePasteToFocusComposer.ts": {
    upstream: UpstreamPasteToFocusComposer,
    substitute: OurPasteToFocusComposer satisfies typeof UpstreamPasteToFocusComposer,
    importers: {
      // A paste with no field to land in, gated by the window's input.
      "apps/web/src/components/ChatView.tsx": [
        "./chat/usePasteToFocusComposer",
        ["usePasteToFocusComposer"],
      ],
    },
  },
  "apps/web/src/components/chat/SideThreadPane.tsx": {
    upstream: UpstreamSideThreadPane,
    substitute: OurSideThreadPane satisfies typeof UpstreamSideThreadPane,
    importers: {
      "apps/web/src/components/chat/RightPanelSurfaceContent.tsx": [
        "./SideThreadPane",
        ["default"],
      ],
    },
  },
  "apps/web/src/lib/sideChatPane.ts": {
    upstream: UpstreamSideChatPane,
    substitute: OurSideChatPane satisfies typeof UpstreamSideChatPane,
    importers: {
      // A Subcell's card and its row in the Agents list, a side chat's row in the details.
      "apps/web/src/components/chat/useThreadLifecycle.tsx": [
        "../../lib/sideChatPane",
        ["openSideThread", "resolveThreadOpenRoute"],
      ],
      "apps/web/src/components/chat/ThreadRelationshipsControl.tsx": [
        "../../lib/sideChatPane",
        ["openSideThread", "resolveThreadOpenRoute"],
      ],
      // A thread on a linked machine: its chip, and the card of one a Cell started there.
      "apps/web/src/components/chat/MarkdownThreadLink.tsx": [
        "../../lib/sideChatPane",
        ["openLinkedThreadRead"],
      ],
      "apps/web/src/state/linkedThreadView.ts": ["../lib/sideChatPane", ["openLinkedThreadRead"]],
      // A thread's parent, and any other Cell of its family, which may be a side chat.
      "apps/web/src/components/ThreadContextChip.tsx": [
        "~/lib/sideChatPane",
        ["resolveThreadOpenRoute"],
      ],
      "apps/web/src/components/ChatView.tsx": ["~/lib/sideChatPane", ["resolveThreadOpenRoute"]],
    },
  },
  "apps/web/src/hooks/useOpenSurfaceInMainView.ts": {
    upstream: UpstreamOpenSurfaceInMainView,
    substitute: OurOpenSurfaceInMainView satisfies typeof UpstreamOpenSurfaceInMainView,
    importers: {
      // A panel tab's "Open in main view".
      "apps/web/src/components/ChatView.tsx": [
        "../hooks/useOpenSurfaceInMainView",
        ["useOpenSurfaceInMainView"],
      ],
    },
  },
  "apps/web/src/hooks/useSideThreadTrigger.ts": {
    upstream: UpstreamSideThreadTrigger,
    substitute: OurSideThreadTrigger satisfies typeof UpstreamSideThreadTrigger,
    importers: {
      // Every row, card and chip that opens one.
      "apps/web/src/components/chat/V2LifecycleRow.tsx": [
        "../../hooks/useSideThreadTrigger",
        ["SideThreadsOpenContext", "useSideThreadTrigger"],
      ],
      "apps/web/src/components/chat/ThreadRelationshipsControl.tsx": [
        "../../hooks/useSideThreadTrigger",
        ["useSideThreadTrigger"],
      ],
      "apps/web/src/components/chat/MarkdownThreadLink.tsx": [
        "../../hooks/useSideThreadTrigger",
        ["useSideThreadTrigger"],
      ],
      "apps/web/src/components/chat/ThreadLineageWorkflowRow.tsx": [
        "../../hooks/useSideThreadTrigger",
        ["useSideThreadTrigger"],
      ],
      "apps/web/src/components/chat/WorkflowOpeningBlock.tsx": [
        "../../hooks/useSideThreadTrigger",
        ["useSideThreadTrigger"],
      ],
      // Where none may open: ours hands on upstream's own context.
      "apps/web/src/components/chat/ReadOnlyThreadTimeline.tsx": [
        "~/hooks/useSideThreadTrigger",
        ["SideThreadsOpenContext"],
      ],
    },
  },
  "apps/web/src/components/chat/useSideChat.ts": {
    upstream: UpstreamUseSideChat,
    substitute: OurUseSideChat satisfies typeof UpstreamUseSideChat,
    importers: {
      // `/side`, and "New side chat" in the panel and the details.
      "apps/web/src/components/ChatView.tsx": ["./chat/useSideChat", ["useSideChat"]],
    },
  },
  "apps/web/src/components/chat/MarkdownCodeBlock.tsx": {
    upstream: UpstreamMarkdownCodeBlock,
    substitute: OurMarkdownCodeBlock satisfies typeof UpstreamMarkdownCodeBlock,
    importers: {
      // Every fenced block of a reply's markdown, so a closed fence of ours draws as ours.
      "apps/web/src/components/ChatMarkdown.tsx": [
        "./chat/MarkdownCodeBlock",
        ["MarkdownCodeBlock", "SuspenseShikiCodeBlock"],
      ],
    },
  },
  "apps/web/src/hooks/useThreadActions.ts": {
    upstream: UpstreamThreadActions,
    substitute: OurThreadActions satisfies typeof UpstreamThreadActions,
    importers: {
      // A settle from the sidebar, its menu or the settle key marks itself.
      "apps/web/src/components/Sidebar.tsx": [
        "../hooks/useThreadActions",
        ["useAcknowledgeThreadWoke", "useThreadActions"],
      ],
      "apps/web/src/hooks/useThreadActionMenu.ts": ["./useThreadActions", ["useThreadActions"]],
      "apps/web/src/components/chat/useThreadLifecycle.tsx": [
        "../../hooks/useThreadActions",
        ["useAcknowledgeThreadWoke", "useThreadActions"],
      ],
    },
  },
  "apps/web/src/components/chat/TimelineUserMessageRow.tsx": {
    upstream: UpstreamUserMessageRow,
    substitute: OurUserMessageRow satisfies typeof UpstreamUserMessageRow,
    importers: {
      // The timeline draws a person's message, or another Cell's, through it.
      "apps/web/src/components/chat/MessagesTimeline.tsx": [
        "./TimelineUserMessageRow",
        ["UserMessageRow"],
      ],
    },
  },
  "apps/web/src/components/chat/TimelineWorkEntryRow.tsx": {
    upstream: UpstreamWorkEntryRow,
    substitute: OurWorkEntryRow satisfies typeof UpstreamWorkEntryRow,
    importers: {
      // The timeline's work rows draw a failed turn, and every other entry, through it.
      "apps/web/src/components/chat/TimelineWorkGroupRows.tsx": [
        "./TimelineWorkEntryRow",
        ["SimpleWorkEntryRow"],
      ],
    },
  },
  "apps/web/src/components/chat/MessagesTimeline.tsx": {
    upstream: UpstreamMessagesTimeline,
    substitute: OurMessagesTimeline satisfies RendersOrNothing<typeof UpstreamMessagesTimeline>,
    importers: {
      // The chat's timeline, whose rows read the work verbs from our context.
      "apps/web/src/components/chat/ThreadTimeline.tsx": [
        "./MessagesTimeline",
        ["MessagesTimeline"],
      ],
    },
  },
  "apps/web/src/components/chat/workspaceFileDrop.ts": {
    upstream: UpstreamWorkspaceFileDrop,
    substitute: OurWorkspaceFileDrop satisfies typeof UpstreamWorkspaceFileDrop,
    importers: {
      // The chat's drop target, which takes a carry into its composer.
      "apps/web/src/components/ChatView.tsx": [
        "./chat/workspaceFileDrop",
        ["makeWorkspaceFileDropHandlers"],
      ],
      // A thread in the sidebar, which takes one into its draft.
      "apps/web/src/components/sidebar/SidebarThreadRow.tsx": [
        "../chat/workspaceFileDrop",
        ["makeWorkspaceFileDropHandlers"],
      ],
    },
  },
  "apps/web/src/components/media/MediaActions.tsx": {
    upstream: UpstreamMediaActions,
    substitute: OurMediaActions satisfies typeof UpstreamMediaActions,
    importers: {
      // A reply's pictures (and videos, which draw through the player below).
      "apps/web/src/components/chat/ChatMarkdownMedia.tsx": [
        "../media/MediaActions",
        ["MediaActions"],
      ],
      // A message's videos.
      "apps/web/src/components/media/MediaVideoPlayer.tsx": ["./MediaActions", ["MediaActions"]],
    },
  },
  "apps/web/src/components/composerContextPresentation.tsx": {
    upstream: UpstreamComposerContextPresentation,
    substitute: OurComposerContextPresentation satisfies typeof UpstreamComposerContextPresentation,
    importers: {
      // The composer's editor draws each chip in the prompt through it.
      "apps/web/src/components/ComposerPromptEditorTiptap.tsx": [
        "./composerContextPresentation",
        ["ComposerContextReferenceChip", "ComposerContextRecordsContext"],
      ],
    },
  },
  "apps/web/src/components/chat/UserMessageContextChips.tsx": {
    upstream: UpstreamUserMessageContextChips,
    substitute: OurUserMessageContextChips satisfies typeof UpstreamUserMessageContextChips,
    importers: {
      // A sent message draws each chip in its words through it.
      "apps/web/src/components/chat/TimelineUserMessageRow.tsx": [
        "./UserMessageContextChips",
        ["UserMessageContextReferenceChip"],
      ],
    },
  },
  "packages/shared/src/threadLinks.ts": {
    upstream: UpstreamThreadLinks,
    substitute: OurThreadLinks satisfies typeof UpstreamThreadLinks,
    importers: {
      // Copy on a Cell's chip in a message.
      "apps/web/src/components/chat/MarkdownThreadLink.tsx": [
        "@t3tools/shared/threadLinks",
        ["formatHostedThreadLink"],
      ],
    },
    serverKeepsUpstream:
      "Its one link through T3's hosted app, an outside MCP client's, takes a seam of its own (`McpOAuth.ts`), as the server has no bundler.",
  },
  "packages/client-runtime/src/threadReference.ts": {
    upstream: UpstreamThreadReference,
    substitute: OurThreadReference satisfies typeof UpstreamThreadReference,
    importers: {
      // Copy Cell: the Cell's menu, upstream's sidebar, the chat's shortcut and the palette.
      "apps/web/src/hooks/useThreadActionMenu.ts": [
        "@t3tools/client-runtime/thread-reference",
        ["threadChipCopyTarget"],
      ],
      "apps/web/src/components/Sidebar.tsx": [
        "@t3tools/client-runtime/thread-reference",
        ["threadChipCopyTarget"],
      ],
      // The shortcut and palette share a resolver for both the open panel and the main Cell.
      "apps/web/src/lib/copyThreadReference.ts": [
        "@t3tools/client-runtime/thread-reference",
        ["resolveThreadReferenceCopyTarget", "threadChipCopyTarget"],
      ],
    },
  },
  "apps/web/src/components/threadActionMenu.logic.ts": {
    upstream: UpstreamThreadActionMenuLogic,
    substitute: OurThreadActionMenuLogic satisfies typeof UpstreamThreadActionMenuLogic,
    importers: {
      "apps/web/src/hooks/useThreadActionMenu.ts": [
        "../components/threadActionMenu.logic",
        ["buildThreadActionMenuItems"],
      ],
      "apps/web/src/components/Sidebar.tsx": [
        "./threadActionMenu.logic",
        ["buildSidebarThreadMenuItems"],
      ],
    },
  },
  "apps/web/src/components/chat/ExpandedImageDialog.tsx": {
    upstream: UpstreamExpandedImageDialog,
    substitute: OurExpandedImageDialog satisfies RendersOrNothing<
      typeof UpstreamExpandedImageDialog
    >,
    importers: {
      "apps/web/src/components/ChatView.tsx": [
        "./chat/ExpandedImageDialog",
        ["ExpandedImageDialogHost", "openExpandedImagePreview"],
      ],
      "apps/web/src/components/ChatMarkdown.tsx": [
        "./chat/ExpandedImageDialog",
        ["ExpandedImageDialog"],
      ],
      "apps/web/src/components/files/MermaidViewer.tsx": [
        "../chat/ExpandedImageDialog",
        ["ExpandedImageDialog"],
      ],
    },
  },
};

const substitutePath = (upstream: string) => NodePath.join(here, SUBSTITUTES[upstream]!);

/** Every (specifier, upstream importer) pair, and the file it must resolve to. */
const expectations = Object.entries(CASES).flatMap(([upstream, { importers }]) =>
  Object.entries(importers).map(([importer, [specifier]]) => ({
    key: `${specifier} from ${importer}`,
    specifier,
    // How our own folder would name the same module.
    ownSpecifier: specifier.startsWith(".") ? fromRepo(upstream) : specifier,
    importer: fromRepo(importer),
    upstream: fromRepo(upstream),
    substitute: substitutePath(upstream),
  })),
);

async function configFor(command: ConfigEnv["command"]): Promise<UserConfig> {
  const env: ConfigEnv = { command, mode: command === "build" ? "production" : "development" };
  return typeof webConfig === "function" ? await webConfig(env) : await webConfig;
}

function importedNames(source: string, specifier: string): string[] {
  const from = specifier.replaceAll(/[/.]/g, (char) => `\\${char}`);
  const pattern = new RegExp(`(?:import|export)\\s*\\{([^}]*)\\}\\s*from\\s*["']${from}["']`, "g");
  const byDefault = new RegExp(`import\\s+\\w+\\s+from\\s*["']${from}["']`).test(source);
  return [
    ...(byDefault ? ["default"] : []),
    ...[...source.matchAll(pattern)].flatMap((match) =>
      match[1]!.split(",").map((name) =>
        name
          .trim()
          .replace(/^type\s+/, "")
          .replace(/\s+as\s+\w+$/, ""),
      ),
    ),
  ];
}

describe("Stemcells' substitutes for upstream modules", () => {
  it("has a case here for every substitute, and every file exists", () => {
    expect(Object.keys(CASES).toSorted()).toEqual(Object.keys(SUBSTITUTES).toSorted());
    for (const upstream of Object.keys(SUBSTITUTES)) {
      expect(NodeFS.existsSync(fromRepo(upstream)), upstream).toBe(true);
      expect(NodeFS.existsSync(substitutePath(upstream)), SUBSTITUTES[upstream]).toBe(true);
    }
  });

  it("each substitute exports every name its upstream module does", () => {
    for (const [upstream, { upstream: theirs, substitute: ours }] of Object.entries(CASES)) {
      expect(Object.keys(ours).toSorted(), upstream).toEqual(Object.keys(theirs).toSorted());
    }
  });

  it("upstream's views still import what we replace from the substituted module", () => {
    // A view that took the name from somewhere else would bypass the substitute.
    for (const { importers } of Object.values(CASES)) {
      for (const [importer, [specifier, names]] of Object.entries(importers)) {
        const source = NodeFS.readFileSync(fromRepo(importer), "utf8");
        expect(importedNames(source, specifier), importer).toEqual(
          expect.arrayContaining([...names]),
        );
      }
    }
  });

  it("the chat shortcut and palette both reach the active reference resolver", () => {
    const source = (path: string) => NodeFS.readFileSync(fromRepo(`apps/web/src/${path}`), "utf8");
    const hook = "../hooks/useActiveCopyReferenceTarget";
    expect(importedNames(source("components/ChatView.tsx"), hook)).toContain(
      "useActiveCopyReferenceReader",
    );
    expect(importedNames(source("components/CommandPalette.tsx"), hook)).toContain(
      "useActiveCopyReferenceTarget",
    );
    expect(
      importedNames(source("hooks/useActiveCopyReferenceTarget.ts"), "../lib/copyThreadReference"),
    ).toContain("resolveActiveReferenceCopyTarget");
  });

  it("a module upstream's tests automock is re-exported by name: Vitest can't automock `export *`", () => {
    const webSource = NodePath.join(webRoot, "src");
    const automocked = new Set(
      NodeFS.readdirSync(webSource, { recursive: true })
        .map(String)
        .filter(
          (file) => /\.test\.tsx?$/.test(file) && !file.startsWith(`stemcells${NodePath.sep}`),
        )
        .flatMap((file) => {
          const source = NodeFS.readFileSync(NodePath.join(webSource, file), "utf8");
          // No factory, or `{ spy: true }`: Vitest builds the mock from the module's exports.
          return [
            ...source.matchAll(
              /vi\.mock\((?:import\(["']([.~][^"']+)["']\)|["']([.~][^"']+)["'])\s*(?:\)|,\s*\{\s*spy:\s*true)/g,
            ),
          ].map(([, imported, named]) => {
            const specifier = (imported ?? named)!;
            return specifier.startsWith("~/")
              ? NodePath.join(webSource, specifier.slice(2))
              : NodePath.resolve(NodePath.dirname(NodePath.join(webSource, file)), specifier);
          });
        }),
    );
    for (const upstream of Object.keys(SUBSTITUTES)) {
      if (!automocked.has(fromRepo(upstream).replace(/\.tsx?$/, ""))) continue;
      expect(NodeFS.readFileSync(substitutePath(upstream), "utf8"), upstream).not.toMatch(
        /export \* from/,
      );
    }
  });

  it("the web app's config builds every target with the substitutes", async () => {
    // Dev and the production build use the config's plugins; both test
    // projects (unit and browser) inherit them through `extends: true`.
    for (const command of ["serve", "build"] as const) {
      const config = await configFor(command);
      const names = (config.plugins ?? []).flat().map((plugin) => (plugin as Plugin)?.name);
      expect(names, command).toContain(substituteUpstreamModules().name);
      const projects = (config.test?.projects ?? []) as ReadonlyArray<{ extends?: unknown }>;
      expect(projects.length, command).toBeGreaterThan(0);
      for (const project of projects) expect(project.extends, command).toBe(true);
    }
  });

  it("dev and the production build say Stemcells where upstream says T3 Code; tests never do", () => {
    // Tests run upstream's code as upstream wrote it (stemcells/brand/nameTransform.ts).
    expect(process.env.VITEST).toBeTruthy();
    expect(substituteUpstreamModules().transform).toBeUndefined();
    const vitest = process.env.VITEST;
    delete process.env.VITEST;
    try {
      const plugin = substituteUpstreamModules();
      // Before GT's compiler, whose own transform is ordered `pre` and reprints the file.
      expect(plugin.transform).toMatchObject({ order: "pre", handler: expect.any(Function) });
      expect(plugin.transformIndexHtml).toMatchObject({
        order: "post",
        handler: expect.any(Function),
      });
      expect(plugin.generateBundle).toBeTypeOf("function");
    } finally {
      process.env.VITEST = vitest;
    }
  });

  it("vitest: this test run hands upstream's code the substitute", () => {
    // Upstream's work log names T3's tools through `@t3tools/shared/t3McpToolPresentation`.
    const read = resolveWorkEntryToolPresentation({
      label: "t3_thread_read",
      toolTitle: "mcp__t3-code__t3_thread_read",
      toolData: {},
    });
    expect(
      read?.displayName,
      "run the web's tests with apps/web's config: pnpm --filter @t3tools/web exec vp test run …",
    ).toMatch(/\bCell\b/);
  });

  it("dev: the dev server resolves upstream's imports to the substitutes", async () => {
    const config = await configFor("serve");
    const server = await createServer({
      ...config,
      configFile: false,
      root: webRoot,
      logLevel: "silent",
      server: { middlewareMode: true, hmr: false, ws: false, warmup: {} },
      optimizeDeps: { noDiscovery: true, include: [] },
    });
    try {
      const container = server.environments.client.pluginContainer;
      const ours = NodePath.join(here, "plugin.ts");
      for (const { key, specifier, ownSpecifier, importer, upstream, substitute } of expectations) {
        expect((await container.resolveId(specifier, importer))?.id, key).toBe(substitute);
        // Our own folder gets upstream's module, so a substitute can wrap it.
        expect((await container.resolveId(ownSpecifier, ours))?.id, key).toBe(upstream);
      }
      // Upstream's own test of a module we replace still gets upstream's, and
      // nothing but such a test does.
      for (const test of UPSTREAM_TESTS_OF_UPSTREAM) {
        const module = test.replace(/(\.\w+)?\.test\.tsx?$/, "");
        const upstream = Object.keys(SUBSTITUTES).find(
          (file) => file.replace(/\.tsx?$/, "") === module,
        );
        expect(upstream, test).toBeDefined();
        const specifier = `./${NodePath.basename(module)}`;
        expect((await container.resolveId(specifier, fromRepo(test)))?.id, test).toBe(
          fromRepo(upstream!),
        );
      }
      const served = await server.transformRequest("/src/components/chat/MarkdownExternalLink.tsx");
      expect(served?.code).toContain("/src/stemcells/upstream/substitutes/favicon.ts");
    } finally {
      await server.close();
    }
  });

  it("build: the production build (what the desktop app ships) bundles the substitutes", async () => {
    // The server's build copies the web's build into the bundle the desktop
    // app serves its window from.
    const serverBuild = NodeFS.readFileSync(fromRepo("apps/server/scripts/cli.ts"), "utf8");
    expect(serverBuild).toContain('"apps/web/dist"');

    const resolved = new Map<string, string | undefined>();
    const probe: Plugin = {
      name: "stemcells:substitutes-probe",
      async buildStart() {
        for (const { key, specifier, importer } of expectations) {
          resolved.set(key, (await this.resolve(specifier, importer))?.id);
        }
      },
    };
    const config = await configFor("build");
    const output = await build({
      ...config,
      configFile: false,
      root: webRoot,
      logLevel: "silent",
      plugins: [...(config.plugins ?? []), probe],
      build: {
        write: false,
        minify: false,
        sourcemap: false,
        manifest: false,
        emptyOutDir: false,
        rollupOptions: {
          input: NodePath.join(webRoot, "src/components/chat/MarkdownExternalLink.tsx"),
          preserveEntrySignatures: "strict",
        },
      },
    });
    for (const { key, substitute } of expectations) expect(resolved.get(key), key).toBe(substitute);

    const outputs = (Array.isArray(output) ? output : [output]).flatMap((result) =>
      "output" in result ? result.output : [],
    );
    const moduleIds = outputs.flatMap((chunk) => ("moduleIds" in chunk ? chunk.moduleIds : []));
    // The substitute only re-exports, so the bundle holds what it re-exports.
    expect(moduleIds).toContain(NodePath.join(here, "../favicon.ts"));
  });

  it("server: imports none of the substituted modules, so needs no substitute", () => {
    // The server runs from source in dev (`node src/bin.ts`), with no bundler
    // to substitute through. A server import of one of these would get
    // upstream's module: give the server a seam of its own instead. Its
    // tests may read upstream's (the server's T3 tools are upstream's).
    const specifiers = Object.values(CASES)
      .filter(({ serverKeepsUpstream }) => serverKeepsUpstream === undefined)
      .flatMap(({ importers }) =>
        Object.values(importers)
          .map(([specifier]) => specifier)
          .filter((specifier) => specifier.startsWith("@")),
      );
    const serverSource = NodePath.join(repoRoot, "apps/server/src");
    const offenders = NodeFS.readdirSync(serverSource, { recursive: true })
      .map(String)
      .filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file))
      .filter((file) => !file.startsWith(`stemcells${NodePath.sep}`))
      .filter((file) => {
        const source = NodeFS.readFileSync(NodePath.join(serverSource, file), "utf8");
        return specifiers.some((specifier) => source.includes(`"${specifier}"`));
      });
    expect(offenders).toEqual([]);
  });
});

/**
 * Contract: a scoped substitute reaches the upstream views in its folder and
 * no others. If this fails after a sync, the usage page draws providers'
 * logos again, or another view lost upstream's.
 */
describe("Stemcells' substitutes for one folder's views", () => {
  const icon = "apps/web/src/components/chat/ProviderInstanceIcon.tsx";
  const scoped = {
    [icon]: {
      upstream: UpstreamProviderInstanceIcon,
      substitute: OurProviderInstanceIcon satisfies typeof UpstreamProviderInstanceIcon,
      // The usage page's provider rows, models, chart, plan sections and model dialog.
      inside: [
        "apps/web/src/components/usage/UsagePage.tsx",
        "apps/web/src/components/usage/UsageProviderChart.tsx",
        "apps/web/src/components/usage/UsageLimitsPooled.tsx",
        "apps/web/src/components/usage/UsageModelDialog.tsx",
      ],
      // Settings' providers keep their logos.
      outside: "apps/web/src/components/settings/ProviderInstanceCard.tsx",
    },
  } as const;

  it("has a case here for every scoped substitute", () => {
    expect(Object.keys(scoped)).toEqual(Object.keys(SCOPED_SUBSTITUTES));
  });

  it("each exports every name its upstream module does", () => {
    for (const [upstream, { upstream: theirs, substitute: ours }] of Object.entries(scoped)) {
      expect(Object.keys(ours).toSorted(), upstream).toEqual(Object.keys(theirs).toSorted());
    }
  });

  it("dev: the folder's views resolve to ours, a view outside it to upstream's", async () => {
    const config = await configFor("serve");
    const server = await createServer({
      ...config,
      configFile: false,
      root: webRoot,
      logLevel: "silent",
      server: { middlewareMode: true, hmr: false, ws: false, warmup: {} },
      optimizeDeps: { noDiscovery: true, include: [] },
    });
    try {
      const container = server.environments.client.pluginContainer;
      for (const [upstream, { inside, outside }] of Object.entries(scoped)) {
        const ours = NodePath.join(here, SCOPED_SUBSTITUTES[upstream]!.file);
        for (const importer of [...inside, outside]) {
          const source = NodeFS.readFileSync(fromRepo(importer), "utf8");
          const specifier = /from\s+["']([^"']*ProviderInstanceIcon)["']/.exec(source)?.[1];
          expect(specifier, importer).toBeDefined();
          expect((await container.resolveId(specifier!, fromRepo(importer)))?.id, importer).toBe(
            inside.includes(importer as never) ? ours : fromRepo(upstream),
          );
        }
      }
    } finally {
      await server.close();
    }
  });
});
