// The phone's substitutes for upstream modules, as the web's (`apps/web/src/stemcells/upstream/
// substitutes/plugin.ts`); CommonJS for Metro's `require`. Only upstream's own files get the
// same-named module in this folder, never a package's or ours, so a substitute can re-export
// what it replaces. A package is named as upstream imports it.
const path = require("node:path");

/** Upstream module (from the repository's root) to its substitute in this folder. */
const SUBSTITUTES = {
  // The opening stands over the app from its first commit, and holds until the first screen is
  // complete: the launch screen's hide, and the home's wait for its rows, tell it how far it is.
  "apps/mobile/src/App.tsx": "App.tsx",
  "apps/mobile/src/features/home/home-launch-splash.ts": "home-launch-splash.ts",
  // No favicon fetched: a link or a page shows the app's own mark.
  "packages/shared/src/favicon.ts": "favicon.ts",
  // Stemcells' mark where T3's showed: the work log's glyph, the header's
  // name, the loading screen's icon and name.
  "apps/mobile/src/components/T3Wordmark.tsx": "T3Wordmark.tsx",
  "apps/mobile/src/components/CompactBrandTitle.tsx": "CompactBrandTitle.tsx",
  "apps/mobile/src/components/BrandMark.tsx": "BrandMark.tsx",
  "apps/mobile/src/components/brandAssets.ts": "brandAssets.ts",
  // T3's own tools in the work log say Cell, not thread.
  "packages/shared/src/t3McpToolPresentation.ts": "t3McpToolPresentation.ts",
  "packages/client-runtime/src/t3ToolSummary.ts": "t3ToolSummary.ts",
  // A subagent is a Subcell: one with no title of its own, and in the
  // background-work line, the line over those waiting on the person, a
  // workflow's count and the composer's pill.
  "packages/client-runtime/src/state/subagentDisplay.ts": "subagentDisplay.ts",
  "packages/client-runtime/src/state/threadExecution.ts": "threadExecution.ts",
  "packages/client-runtime/src/state/threads.ts": "threads.ts",
  "packages/client-runtime/src/state/subagentRuntime.ts": "subagentRuntime.ts",
  "packages/client-runtime/src/state/threadSubagents.ts": "threadSubagents.ts",
  // A chat's browser tabs open in the column beside it, as its Device panel does.
  "apps/mobile/src/features/browser/browser-preview-button.tsx": "browser-preview-button.tsx",
  "apps/mobile/src/features/browser/ThreadBrowserFloat.tsx": "ThreadBrowserFloat.tsx",
  // A Cell's name heads its chat, and the feed fades under the composer.
  "apps/mobile/src/features/threads/ThreadComposer.tsx": "ThreadComposer.tsx",
  // What floats over the composer stands in one dock at its top right, with Aski's button.
  "apps/mobile/src/features/threads/floating-working-control.tsx": "floating-working-control.tsx",
  // A send flies from where its words and pictures stood: probes over the editor, the tray and
  // the closed composer's thumbnails.
  "apps/mobile/src/components/ComposerEditor.tsx": "ComposerEditor.tsx",
  "apps/mobile/src/components/ComposerAttachmentStrip.tsx": "ComposerAttachmentStrip.tsx",
  // The feed keeps its end as the ask a Cell's chat ends on comes into its footer.
  "apps/mobile/src/features/threads/threadFeedEndFollow.ts": "threadFeedEndFollow.ts",
  "apps/mobile/src/features/threads/ThreadHeader.tsx": "ThreadHeader.tsx",
  // A new chat's options are chips under its headline: the machine it runs on, and the
  // checkout and branch drawn as chips there.
  "apps/mobile/src/features/threads/DraftEnvironmentControl.tsx": "DraftEnvironmentControl.tsx",
  "apps/mobile/src/components/ComposerToolbar.tsx": "ComposerToolbar.tsx",
  // iOS's bar: in a chat, the Cell beside its name, one Code menu, no band behind it.
  "apps/mobile/src/components/ui/AppBar.tsx": "AppBar.tsx",
  // On the open Duo a chat's bar has no button to maximize it.
  "apps/mobile/src/features/layout/useSidebarToggle.ts": "useSidebarToggle.ts",
  // The home's header says Cells where its brand isn't drawn.
  "apps/mobile/src/features/layout/workspace/brand-header-options.tsx": "brand-header-options.tsx",
  // The home's header floats over what scrolls, no band behind it; what
  // scrolls fades into the ground under it.
  "apps/mobile/src/native/NativeScrollViewMarker.tsx": "NativeScrollViewMarker.tsx",
  // The home: one stage of Cells at a time, its pill at the foot, each
  // stage's shelves open.
  "apps/mobile/src/features/home/HomeScreen.tsx": "HomeScreen.tsx",
  "apps/mobile/src/features/home/ThreadListFilters.tsx": "ThreadListFilters.tsx",
  // T3's undo notice, or else its machine-load pill, stands over the stages' pill and the disk's
  // cards; a Sleep or a Snooze shows no undo, so the pill stays through them.
  "apps/mobile/src/features/home/ThreadUndoNotice.tsx": "ThreadUndoNotice.tsx",
  "apps/mobile/src/features/home/thread-undo-notice.ts": "thread-undo-notice.ts",
  // T3's machine-load pill warns of memory and overload; low disk is the home's disk cards'.
  "packages/client-runtime/src/hostPressureDismissals.ts": "hostPressureDismissals.ts",
  // The header says Cells while the phone loads or syncs them.
  "apps/mobile/src/features/home/workspace-connection-status.ts": "workspace-connection-status.ts",
  // The home's title row goes up with the list in front, as iOS's large title does.
  "apps/mobile/src/features/home/WorkspaceConnectionTitle.tsx": "WorkspaceConnectionTitle.tsx",
  "apps/mobile/src/features/threads/thread-list-v2-row-appearance.ts":
    "thread-list-v2-row-appearance.ts",
  // A flying Cell's row reads at full contrast: its light says it flies.
  "apps/mobile/src/features/threads/thread-row-emphasis.ts": "thread-row-emphasis.ts",
  "apps/mobile/src/features/threads/use-thread-list-v2-shelf-preferences.ts":
    "use-thread-list-v2-shelf-preferences.ts",
  // A row moves to its new slot on the lists' one motion, the Mac's (`home/listMotion.ts`).
  "apps/mobile/src/features/threads/threadListAnimations.ts": "threadListAnimations.ts",
  // Awake holds still and Asleep lists the latest asleep first: T3's list moves a Cell by its runs.
  "apps/mobile/src/features/threads/useThreadListV2.ts": "useThreadListV2.ts",
  // The usage chart is the Mac's, a smoothed line per agent over a faint fill,
  // and an agent whose Cells wear a body of their own is drawn in its colour.
  "apps/mobile/src/features/usage/UsageDailyChart.ios.tsx": "UsageDailyChart.tsx",
  "apps/mobile/src/features/usage/UsageDailyChart.tsx": "UsageDailyChart.tsx",
  "apps/mobile/src/features/usage/usageProviders.ts": "usageProviders.ts",
  // The + opens Add to Chat: your photos, the camera first, picks in order.
  "apps/mobile/src/features/threads/ComposerAttachmentButton.tsx": "ComposerAttachmentButton.tsx",
  // Originals from Add to Chat join the draft as untouched files, never as images for a model.
  "apps/mobile/src/lib/composerImages.ts": "composerImages.ts",
  // A message's picture and video chips read "Image 1", "Video 2", as on the Mac.
  "apps/mobile/src/lib/enrichedLinkPresentation.ts": "enrichedLinkPresentation.ts",
  "apps/mobile/src/features/threads/ThreadDetailScreen.tsx": "ThreadDetailScreen.tsx",
  // A new chat's project list says how each project was last used, read once for the list.
  "apps/mobile/src/features/threads/NewTaskRouteScreen.tsx": "NewTaskRouteScreen.tsx",
  "apps/mobile/src/native/SelectableMarkdownText.tsx": "SelectableMarkdownText.tsx",
  // Copy Cell copies the Cell's name and its own link, never one through
  // T3's hosted app, in Cell words (`stemcells/words/copyCell.ts`).
  "packages/shared/src/threadLinks.ts": "threadLinks.ts",
  "packages/client-runtime/src/threadReference.ts": "threadReference.ts",
  // Aski's instance is Aski's: a Cell, a new chat or a scheduled task never offers it, nor badges
  // Claude for it.
  "apps/mobile/src/lib/modelOptions.ts": "modelOptions.ts",
  "apps/mobile/src/components/ui/Dialog.tsx": "Dialog.tsx",
  // A picture tapped in a chat pages through every picture in the chat, not its message's alone.
  "apps/mobile/src/components/ui/FilePreviewGallery.tsx": "FilePreviewGallery.tsx",
  // A Share of a host file shows its download, with a Cancel, and an unchanged file isn't
  // downloaded twice (`share/downloads.ts`).
  "apps/mobile/src/lib/attachmentDownload.ts": "attachmentDownload.ts",
};

/** Package upstream's code imports, by name, to its substitute in this folder. */
const PACKAGES = {
  // Upstream's hide of the launch screen is one of the opening's cues; the opening hides it.
  "expo-splash-screen": "expo-splash-screen.ts",
  // The photos picked on Add to Chat reach T3's photo picking as its
  // picker's own.
  "expo-image-picker": "expo-image-picker.ts",
  // T3's crash reporter records nothing, and sends nothing.
  "expo-observe": "expo-observe.ts",
  // A reply's `chart` fence draws as its chart, where the package draws a code block, and its
  // pictures keep one frame from their first frame.
  "react-native-enriched-markdown": "react-native-enriched-markdown.tsx",
  // A chat starts at its top, and follows its end once it fills the screen.
  "@legendapp/list/keyboard": "legendapp-list-keyboard.tsx",
};

const repoRoot = path.resolve(__dirname, "../../../../../..");
const ourRoot = path.resolve(__dirname, "../..");
const nodeModules = `${path.sep}node_modules${path.sep}`;

const substituteOf = new Map(
  Object.entries(SUBSTITUTES).map(([upstream, ours]) => [
    path.join(repoRoot, upstream),
    path.join(__dirname, ours),
  ]),
);

/** @param {string} file */
const isOurs = (file) => file.startsWith(ourRoot + path.sep);

/**
 * The module `file` tests, without its extension or platform, when `file` is a test.
 * @param {string} file
 */
const testOf = (file) => /^(.*?)(?:\.(?:ios|android|native|web))?\.test\.[^./]+$/.exec(file)?.[1];

/**
 * A module's path without its extension or platform (`ComposerEditor.ios.tsx`: `ComposerEditor`).
 * @param {string} file
 */
const moduleOf = (file) => file.replace(/(?:\.(?:ios|android|native|web))?\.[^./]+$/, "");

/**
 * The substitute for package `name` imported from `file`, when `file` is upstream's. Metro caches
 * a package's resolution per importing folder, so this must answer alike for a folder's files.
 * @param {string} name
 * @param {string} file
 */
const packageSubstitute = (name, file) => {
  const ours = Object.hasOwn(PACKAGES, name)
    ? PACKAGES[/** @type {keyof typeof PACKAGES} */ (name)]
    : undefined;
  return ours === undefined || isOurs(file) || file.includes(nodeModules)
    ? undefined
    : path.join(__dirname, ours);
};

/**
 * Metro: wraps the config's `resolveRequest` (or Metro's) so upstream's importers get substitutes.
 * @template {(context: any, moduleName: string, platform: string | null) => any} Resolve
 * @param {Resolve | undefined} resolveRequest
 * @returns {Resolve}
 */
function substituteRequests(resolveRequest) {
  return /** @type {Resolve} */ (
    (context, moduleName, platform) => {
      const ours = packageSubstitute(moduleName, context.originModulePath);
      if (ours !== undefined) return { type: "sourceFile", filePath: ours };
      const resolution = (resolveRequest ?? context.resolveRequest)(context, moduleName, platform);
      if (resolution.type !== "sourceFile" || isOurs(context.originModulePath)) return resolution;
      const substitute = substituteOf.get(resolution.filePath);
      return substitute === undefined ? resolution : { type: "sourceFile", filePath: substitute };
    }
  );
}

/** Vite, for the phone's tests: the web's plugin, with this table. */
function substituteUpstreamModules() {
  return {
    name: "stemcells:substitute-upstream-modules",
    enforce: /** @type {const} */ ("pre"),
    /**
     * @this {{ resolve: (source: string, importer: string, options: object) => Promise<{ id: string, external?: unknown } | null> }}
     * @param {string} source
     * @param {string | undefined} importer
     * @param {object} options
     */
    async resolveId(source, importer, options) {
      if (importer === undefined || isOurs(importer)) return null;
      const ours = packageSubstitute(source, importer);
      if (ours !== undefined) return ours;
      const resolved = await this.resolve(source, importer, { ...options, skipSelf: true });
      if (resolved === null || resolved.external) return resolved;
      // Upstream's test of a module tests upstream's module.
      if (testOf(importer) === moduleOf(resolved.id)) return resolved;
      return substituteOf.get(resolved.id) ?? resolved;
    },
  };
}

module.exports = { PACKAGES, SUBSTITUTES, substituteRequests, substituteUpstreamModules };
