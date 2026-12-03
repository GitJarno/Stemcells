/**
 * What Look needs of upstream: a Cell's right panel (open, empty, its last surface), closing and
 * reopening it through upstream's store, whether the window fits the panel inline, and the focus
 * facts that say an Esc is someone else's.
 */
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import type { PreviewNavStatus } from "@t3tools/contracts";
import { getTerminalLabel } from "@t3tools/shared/terminalLabels";

import { isCommandPaletteOpen } from "../../commandPaletteBus";
import { floatBrowserSurface } from "../../components/preview/agentOpenedPreviews";
import { isContextMenuOpen } from "../../contextMenuFallback";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import { isTerminalFocused } from "../../lib/terminalFocus";
import { linkedThreadTitle } from "../../linkedThreadSurface";
import {
  browserMiniPlayerSource,
  previewMiniPlayerSourceKey,
  selectThreadPreviewMiniPlayer,
  usePreviewMiniPlayerStore,
  type PreviewMiniPlayerSource,
} from "../../previewMiniPlayerStore";
import { readThreadPreviewState, useThreadPreviewState } from "../../previewStateStore";
import { RIGHT_PANEL_INLINE_LAYOUT_MEDIA_QUERY } from "../../rightPanelLayout";
import {
  selectActiveRightPanelSurface,
  selectSelectedRightPanelSurface,
  selectThreadRightPanelState,
  useRightPanelStore,
  type RightPanelSurface,
} from "../../rightPanelStore";
import { useQuietThreadShell } from "../../state/entities";
import { CELL } from "../../../../../stemcells/words/cells.ts";
import type { CellRef } from "../tabs/layout";
import { layerOpen } from "./layers";
import { threadRefOf } from "./routes";
import { formatSubagentDisplayTitle } from "./substitutes/subagentDisplay";

/** Whether the Cell's right panel is open. Upstream keeps it per thread, a draft's under its thread. */
export function useCellPanelOpen(cell: CellRef | null): boolean {
  return useRightPanelStore((state) =>
    cell ? selectThreadRightPanelState(state.byThreadKey, threadRefOf(cell)).isOpen : false,
  );
}

/**
 * Whether the Cell's right panel is open on no surface, where upstream
 * shows its picker ("Open a surface").
 */
export function useCellPanelEmpty(cell: CellRef | null): boolean {
  return useRightPanelStore((state) => {
    if (!cell) return false;
    const ref = threadRefOf(cell);
    return (
      selectThreadRightPanelState(state.byThreadKey, ref).isOpen &&
      selectActiveRightPanelSurface(state.byThreadKey, ref) === null
    );
  });
}

/** Whether the Cell's right panel is open on a browser. */
export function useCellPanelOnBrowser(cell: CellRef | null): boolean {
  return useRightPanelStore((state) => {
    if (!cell) return false;
    const ref = threadRefOf(cell);
    return (
      selectThreadRightPanelState(state.byThreadKey, ref).isOpen &&
      selectActiveRightPanelSurface(state.byThreadKey, ref)?.kind === "preview"
    );
  });
}

/**
 * Closes the Cell's right panel as upstream's close does (`useRightPanelActions`,
 * `closePreviewPanel`): a browser that went somewhere, or a device, floats on over the chat,
 * tucked where there's no room, and the panel leaves maximized. Its surfaces stay, so reopening
 * shows the same.
 */
export function closeCellPanel(cell: CellRef): void {
  const ref = threadRefOf(cell);
  const store = useRightPanelStore.getState();
  if (!selectThreadRightPanelState(store.byThreadKey, ref).isOpen) return;
  const surface = selectActiveRightPanelSurface(store.byThreadKey, ref);
  if (surface?.kind === "preview" && surface.resourceId) {
    floatBrowserSurface(ref, surface.resourceId, readThreadPreviewState(ref));
  } else {
    const floater = floaterOf(surface);
    if (floater !== null) usePreviewMiniPlayerStore.getState().open(ref, floater);
  }
  store.setMaximized(ref, false);
  store.close(ref);
}

/** What upstream floats when its panel closes on a surface: a browser, a device, or nothing. */
function floaterOf(surface: RightPanelSurface | null): PreviewMiniPlayerSource | null {
  if (surface?.kind === "preview" && surface.resourceId) {
    return browserMiniPlayerSource(surface.resourceId);
  }
  if (surface?.kind === "device" && surface.target) return { kind: "device", ...surface.target };
  return null;
}

/**
 * Whether the surface the Cell's panel last showed floats over its chat
 * (or is tucked at its edge), so the chat already shows it.
 */
export function useCellSurfaceFloats(cell: CellRef | null): boolean {
  const ref = cell ? threadRefOf(cell) : null;
  const surface = useRightPanelStore((state) =>
    ref ? selectSelectedRightPanelSurface(state.byThreadKey, ref) : null,
  );
  const floating = usePreviewMiniPlayerStore((state) =>
    selectThreadPreviewMiniPlayer(state.byThreadKey, ref),
  );
  const floater = floaterOf(surface);
  return (
    floater !== null &&
    floating !== null &&
    previewMiniPlayerSourceKey(floater) === previewMiniPlayerSourceKey(floating.source)
  );
}

/** Reopens the Cell's right panel on the surface it last showed. */
export function openCellPanel(cell: CellRef): void {
  useRightPanelStore.getState().show(threadRefOf(cell));
}

/**
 * The name of the surface the Cell's panel shows or last showed, as
 * upstream's panel tab names it; null when it has none.
 */
export function useCellSurfaceName(cell: CellRef | null): string | null {
  const ref = cell ? threadRefOf(cell) : null;
  const surface = useRightPanelStore((state) =>
    ref ? selectSelectedRightPanelSurface(state.byThreadKey, ref) : null,
  );
  const previews = useThreadPreviewState(surface?.kind === "preview" ? ref : null);
  const thread = useQuietThreadShell(
    ref && surface?.kind === "thread"
      ? { environmentId: ref.environmentId, threadId: surface.threadId }
      : null,
  );
  if (surface === null) return null;
  return surfaceName(surface, (id) => previews.sessions[id]?.navStatus ?? null, thread);
}

/**
 * Upstream's tab title for a surface (`RightPanelTabs`' `surfaceTitle`, and its tab's own for a
 * `thread` it knows).
 */
export function surfaceName(
  surface: RightPanelSurface,
  navStatusOf: (previewId: string) => PreviewNavStatus | null,
  thread: Pick<EnvironmentThreadShell, "title" | "lineage"> | null = null,
): string {
  switch (surface.kind) {
    case "diff":
      return "Diff";
    case "files":
      return "Files";
    case "file":
      return surface.relativePath.split(/[/\\]/).at(-1) ?? surface.relativePath;
    case "terminal":
      return getTerminalLabel(surface.activeTerminalId);
    case "pull-request":
      return `#${surface.number}`;
    case "pull-requests":
      return "Linked items";
    case "issue":
      return /^\d+$/.test(surface.key) ? `#${surface.key}` : surface.key;
    case "device":
      return surface.title ?? surface.target?.name ?? "Device";
    case "thread":
      if (thread === null) return CELL.one;
      return thread.lineage.sideChat === true
        ? thread.title
        : formatSubagentDisplayTitle(thread.title);
    case "workflow-run":
      return surface.title;
    case "linked-thread":
      return linkedThreadTitle(surface, `${CELL.one} on ${surface.label}`);
    case "preview":
      return browserName(surface.resourceId ? navStatusOf(surface.resourceId) : null);
  }
}

/** Upstream's tab title for a browser: its page's title, else its host. */
export function browserName(status: PreviewNavStatus | null): string {
  if (status === null || status._tag === "Idle") return "Browser";
  if (status.title.trim().length > 0) return status.title;
  try {
    return new URL(status.url).host || "Browser";
  } catch {
    return "Browser";
  }
}

/**
 * Whether upstream puts the Cell's panel beside its chat, not in its sheet: the window is wide
 * enough, or the panel is maximized, which a narrow window keeps inline too.
 */
export function useInlinePanels(cell: CellRef | null): boolean {
  const narrow = useMediaQuery(RIGHT_PANEL_INLINE_LAYOUT_MEDIA_QUERY);
  const maximized = useRightPanelStore((state) =>
    cell
      ? selectThreadRightPanelState(state.byThreadKey, threadRefOf(cell)).maximized === true
      : false,
  );
  return !narrow || maximized;
}

/**
 * What answers Esc itself beside upstream's layers (`layers.ts`): the right
 * panel's sheet while it is open or still leaving (it stays mounted closed),
 * a chat's find bar, and a chat's full-screen app view.
 */
const ESCAPE_HOLDERS = [
  '[data-slot="sheet-popup"]:is([data-open],[data-ending-style])',
  "[data-thread-find-bar]",
  "[data-mcp-app-fullscreen]",
].join(", ");

/**
 * Whether something of upstream's holds Esc now: an open layer (not one kept mounted closed),
 * the command palette, a context menu, or focus in a terminal or the desktop browser's page,
 * which take the key. The server browser's page is a text field and stops the keys it sends.
 */
export function escapeHeldElsewhere(): boolean {
  return (
    isCommandPaletteOpen() ||
    isContextMenuOpen() ||
    isTerminalFocused() ||
    document.activeElement?.tagName === "WEBVIEW" ||
    layerOpen() ||
    document.querySelector(ESCAPE_HOLDERS) !== null
  );
}
