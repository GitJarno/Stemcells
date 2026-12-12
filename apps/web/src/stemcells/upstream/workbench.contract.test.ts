/**
 * Upstream behaviour Look relies on (`workbench.ts`, `workbench/look.css`).
 * A failure here after a sync names the contract that moved; the fix goes
 * in this adapter or in Look's stylesheet, not in the tabs.
 */
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import { EnvironmentId, ThreadId, type PreviewSessionSnapshot } from "@t3tools/contracts";
import { beforeEach, describe, expect, expectTypeOf, it } from "vite-plus/test";

import chatView from "../../components/ChatView.tsx?raw";
import chatRightPanel from "../../components/chat/ChatRightPanel.tsx?raw";
import rightPanelActions from "../../components/chat/useRightPanelActions.ts?raw";
import mcpAppFrame from "../../components/chat/McpAppFrame.tsx?raw";
import threadFindBar from "../../components/chat/ThreadFindBar.tsx?raw";
import serverBrowser from "../../browser/ServerBrowserSurface.tsx?raw";
import hostedBrowser from "../../browser/HostedBrowserWebview.tsx?raw";
import composerEditor from "../../components/ComposerPromptEditorTiptap.tsx?raw";
import previewPanelShell from "../../components/preview/PreviewPanelShell.tsx?raw";
import rightPanelTabs from "../../components/RightPanelTabs.tsx?raw";
import resizeHandle from "../../components/preview/RightPanelResizeHandle.tsx?raw";
import dialog from "../../components/ui/dialog.tsx?raw";
import menu from "../../components/ui/menu.tsx?raw";
import popover from "../../components/ui/popover.tsx?raw";
import select from "../../components/ui/select.tsx?raw";
import sheet from "../../components/ui/sheet.tsx?raw";
import threadShell from "../../../../../packages/client-runtime/src/state/threadShell.ts?raw";
import { RESIZABLE_WIDTH_PROPERTY } from "../../hooks/useResizableWidth";
import {
  __resetClientSettingsPersistenceForTests,
  __setClientSettingsForTests,
  getClientSettings,
} from "../../hooks/useSettings";
import { RIGHT_PANEL_INLINE_LAYOUT_MEDIA_QUERY } from "../../rightPanelLayout";
import {
  browserMiniPlayerSource,
  selectThreadPreviewMiniPlayer,
  usePreviewMiniPlayerStore,
} from "../../previewMiniPlayerStore";
import { resetPreviewStateForTests, updatePreviewServerSnapshot } from "../../previewStateStore";
import {
  selectActiveRightPanelSurface,
  selectSelectedRightPanelSurface,
  selectThreadRightPanelState,
  useRightPanelStore,
} from "../../rightPanelStore";
import type { CellRef } from "../tabs/layout";
import { threadRefOf } from "./routes";
import { closeCellPanel, openCellPanel, surfaceName } from "./workbench";

const thread: CellRef = { environmentId: "env-look", threadId: "thread-look", draftId: null };
const asDraft: CellRef = { ...thread, draftId: "draft-look" };

beforeEach(() => {
  __resetClientSettingsPersistenceForTests();
  resetPreviewStateForTests();
  usePreviewMiniPlayerStore.setState({ byThreadKey: {} });
  useRightPanelStore.setState({
    byThreadKey: {},
    threadPanelVisibilityByThreadKey: {},
    userActionRevisionByThreadKey: {},
    closeRevisionByThreadKey: {},
  });
});

const panel = (cell: CellRef) =>
  selectThreadRightPanelState(useRightPanelStore.getState().byThreadKey, threadRefOf(cell));

describe("Look's contracts with upstream's right panel", () => {
  it("closing keeps the panel's surfaces, and reopening shows the one it showed", () => {
    const ref = threadRefOf(thread);
    useRightPanelStore.getState().openFile(ref, "src/garden.ts");
    useRightPanelStore.getState().open(ref, "diff");
    expect(panel(thread).isOpen).toBe(true);

    closeCellPanel(thread);
    expect(panel(thread).isOpen).toBe(false);
    expect(panel(thread).surfaces.map((surface) => surface.id)).toEqual([
      "file:src/garden.ts",
      "diff",
    ]);
    expect(
      selectSelectedRightPanelSurface(useRightPanelStore.getState().byThreadKey, ref)?.id,
    ).toBe("diff");

    openCellPanel(thread);
    expect(panel(thread).isOpen).toBe(true);
    expect(panel(thread).activeSurfaceId).toBe("diff");
  });

  it("closing floats a browser or device as upstream's own close does, and nothing else", () => {
    // Every close upstream's chat makes floats what the panel showed, as Auto-show says.
    expect(rightPanelActions).toMatch(
      /const closePreviewPanel = \(\) => \{[\s\S]*?const source = panelSurfaceMiniPlayerSource\(activeRightPanelSurface\);\s*if \(source\) \{\s*floatPanelSurfaceOnClose\(activeThreadRef, source, \{\s*autoShowFloatingPreview: getClientSettings\(\)\.browserAutoShowFloatingPreview,\s*previewState: activePreviewState,[\s\S]*?setMaximized\(activeThreadRef, false\)/,
    );
    const ref = threadRefOf(thread);
    const floating = () =>
      selectThreadPreviewMiniPlayer(usePreviewMiniPlayerStore.getState().byThreadKey, ref);
    const browse = (navStatus: PreviewSessionSnapshot["navStatus"]) =>
      updatePreviewServerSnapshot(ref, {
        threadId: thread.threadId,
        tabId: "tab-garden",
        navStatus,
        canGoBack: false,
        canGoForward: false,
        updatedAt: new Date(0).toISOString(),
      });

    useRightPanelStore.getState().open(ref, "diff");
    closeCellPanel(thread);
    expect(floating()).toBeNull();

    // A browser that never left its empty page floats nothing.
    useRightPanelStore.getState().openBrowser(ref, "tab-garden");
    browse({ _tag: "Idle" });
    closeCellPanel(thread);
    expect(panel(thread).isOpen).toBe(false);
    expect(floating()).toBeNull();

    // With Auto-show floating preview off, a close floats nothing.
    __setClientSettingsForTests({
      ...getClientSettings(),
      browserAutoShowFloatingPreview: false,
    });
    useRightPanelStore.getState().openBrowser(ref, "tab-garden");
    browse({ _tag: "Loading", url: "http://localhost:5173/", title: "" });
    closeCellPanel(thread);
    expect(panel(thread).isOpen).toBe(false);
    expect(floating()).toBeNull();

    __setClientSettingsForTests({ ...getClientSettings(), browserAutoShowFloatingPreview: true });
    useRightPanelStore.getState().openBrowser(ref, "tab-garden");
    closeCellPanel(thread);
    expect(panel(thread).isOpen).toBe(false);
    expect(floating()?.source).toEqual(browserMiniPlayerSource("tab-garden"));
  });

  it("a draft's panel is its thread's, so sending the draft keeps Look's Cell", () => {
    useRightPanelStore.getState().open(threadRefOf(asDraft), "files");
    expect(panel(thread).isOpen).toBe(true);
  });

  it("closing a closed panel isn't a choice the user made", () => {
    const ref = threadRefOf(thread);
    const before = useRightPanelStore.getState().getUserActionRevision(ref);
    closeCellPanel(thread);
    expect(useRightPanelStore.getState().getUserActionRevision(ref)).toBe(before);
  });

  it("a panel opened with nothing in it shows the picker, which only closing the panel leaves", () => {
    // The workbench's × and Esc close an empty one (EmptyWorkbenchClose):
    // upstream's picker has no way out of its own.
    const ref = threadRefOf(thread);
    useRightPanelStore.getState().toggleVisibility(ref);
    expect(panel(thread).isOpen).toBe(true);
    expect(selectActiveRightPanelSurface(useRightPanelStore.getState().byThreadKey, ref)).toBe(
      null,
    );
    expect(chatView).toMatch(
      /const activeRightPanelSurface = rightPanelState\.isOpen\s*\? \(rightPanelState\.surfaces\.find\(\(surface\) => surface\.id === rightPanelState\.activeSurfaceId\) \?\?\s*null\)\s*: null;/,
    );
    expect(chatView).toContain("activeSurfaceId={renderedRightPanelSurface?.id ?? null}");
    expect(rightPanelTabs).toMatch(/props\.activeSurfaceId === null \? \(\s*<RightPanelEmptyState/);

    closeCellPanel(thread);
    expect(panel(thread).isOpen).toBe(false);
  });

  it("the chip names a surface as the panel's tab does", () => {
    const noPreview = () => null;
    expect(surfaceName({ id: "diff", kind: "diff" }, noPreview)).toBe("Diff");
    expect(
      surfaceName(
        {
          id: "file:src/garden.ts",
          kind: "file",
          relativePath: "src/garden.ts",
          revealLine: null,
          revealRequestId: 0,
        },
        noPreview,
      ),
    ).toBe("garden.ts");
    expect(
      surfaceName({ id: "browser:tab", kind: "preview", resourceId: "tab" }, () => ({
        _tag: "Success",
        url: "http://localhost:5173/",
        title: "",
      })),
    ).toBe("localhost:5173");

    // A Subcell's or side chat's tab is named by its thread, a linked one's by the title it opened
    // with, as `SurfaceTab` and `surfaceTitle` name them.
    expect(rightPanelTabs).toMatch(
      /sideChatShell\.lineage\.sideChat === true\s*\? sideChatShell\.title\s*: formatSubagentDisplayTitle\(sideChatShell\.title\);/,
    );
    const opened = {
      id: "thread:opened",
      kind: "thread",
      threadId: ThreadId.make("opened"),
    } as const;
    const named = (title: string, sideChat: boolean) =>
      surfaceName(opened, noPreview, {
        title,
        lineage: { sideChat, parentThreadId: null, relationshipToParent: null },
      } as never);
    expect(named("Check totals", false)).toBe("Check totals");
    expect(named("Why this layout?", true)).toBe("Why this layout?");
    const linked = {
      id: "linked-thread:opened",
      kind: "linked-thread",
      viaEnvironmentId: EnvironmentId.make("here"),
      environmentId: EnvironmentId.make("there"),
      threadId: ThreadId.make("opened"),
      label: "Studio",
    } as const;
    expect(surfaceName({ ...linked, title: "Nightly build" }, noPreview)).toBe("Nightly build");
    expect(surfaceName({ ...linked, title: null }, noPreview)).toBe("Cell on Studio");
  });

  it("the thread view puts its panel in a sheet below upstream's breakpoint, unless maximized", () => {
    expect(RIGHT_PANEL_INLINE_LAYOUT_MEDIA_QUERY).toBe("(max-width: 980px)");
    expect(chatView).toContain("const prefersPlanSidebarSheet = useRightPanelSheetLayout();");
    expect(chatView).toMatch(
      /const storedRightPanelState = useRightPanelStore\(\(state\) =>\s*selectThreadRightPanelState\(state\.byThreadKey, activeThreadRef\),?\s*\);/,
    );
    expect(chatView).toMatch(
      /const rightPanelState = poppedOut\s*\? withoutConversationSurfaces\(storedRightPanelState\)\s*: storedRightPanelState;/,
    );
    expect(chatView).toContain(
      "const shouldUsePlanSidebarSheet = prefersPlanSidebarSheet && rightPanelState.maximized !== true;",
    );
    expect(chatView).toContain("sheet={shouldUsePlanSidebarSheet}");
  });
});

describe("what a send is", () => {
  it("the shell records when the user last wrote, apart from wakes and agents' messages", () => {
    expectTypeOf<EnvironmentThreadShell>().toHaveProperty("latestUserAuthoredMessageAt");
    expectTypeOf<EnvironmentThreadShell>().toHaveProperty("latestUserMessageAt");
  });

  it("the quiet shell passes a new message of the user's through while a run streams", () => {
    // The streaming ticks it ignores; the user's last message isn't one.
    expect(threadShell).toContain("function sameQuietThreadShell(");
    expect(threadShell).not.toMatch(/latestUser\w*MessageAt: after\./);
  });
});

describe("the DOM Look's stylesheet and Esc read", () => {
  it("the inline panel takes its width from a custom property, beside a resize separator", () => {
    expect(RESIZABLE_WIDTH_PROPERTY).toBe("--resizable-width");
    expect(previewPanelShell).toContain("data-preview-panel-mode={props.mode}");
    expect(previewPanelShell).toContain("width: `calc(var(${RESIZABLE_WIDTH_PROPERTY}) - 1px)`");
    expect(previewPanelShell).toContain("<RightPanelResizeHandle handlers={handlers} />");
    expect(resizeHandle).toContain('role="separator"');
  });

  it("the panel paints its own ground, which what it shows fades in over", () => {
    // workspace.css fades a surface arriving with its page in over the frame.
    expect(previewPanelShell).toMatch(/"relative flex [^"]*\bbg-background\b/);
  });

  it("the inline panel's tab bar keeps room at its right end, where the workbench's × stands", () => {
    // Only the sheet gets the chat's controls in its tab bar; inline, the room stays empty.
    expect(chatRightPanel.match(/\blayoutControls=\{/g)).toHaveLength(1);
    expect(chatRightPanel).toMatch(/<RightPanelSheet[\s\S]*?layoutControls=\{/);
    expect(rightPanelTabs).toContain(
      'props.mode === "inline" && !props.layoutControls ? "pr-28" : "pr-3"',
    );
  });

  it("open overlays mark their popups; the find bar and a full-screen app view mark themselves", () => {
    for (const [source, slot] of [
      [dialog, "dialog-popup"],
      [sheet, "sheet-popup"],
      [popover, "popover-popup"],
      [menu, "menu-popup"],
      [select, "select-popup"],
    ] as const) {
      expect(source).toContain(`data-slot="${slot}"`);
    }
    expect(threadFindBar).toContain("data-thread-find-bar");
    expect(mcpAppFrame).toContain("data-mcp-app-fullscreen=");
  });

  it("a browser's page takes the keys: the desktop's in a webview, the server's in a field", () => {
    expect(hostedBrowser).toContain("<webview");
    expect(serverBrowser).toMatch(/<textarea\s+ref=\{inputRef\}\s+aria-label=\{gt`Browser page`\}/);
  });

  it("the composer stops an Esc it uses, so the key never reaches the window", () => {
    expect(composerEditor).toMatch(
      /const handled = handler\(event\.key, event\);\s*if \(handled\) \{\s*event\.preventDefault\(\);\s*event\.stopPropagation\(\);/,
    );
  });
});
