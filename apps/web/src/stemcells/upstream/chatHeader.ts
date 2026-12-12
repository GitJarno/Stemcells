/**
 * Upstream's chat header jobs, for the line over a Cell's composer in a pane: the thread's menu
 * and rename, a new chat in its project, the way back to its parent, and where it runs. Each is
 * upstream's own code or its header ported as is; `chatHeader.contract.test.ts` pins it.
 */
import { useAtomValue } from "@effect/atom-react";
import { scopedThreadKey, scopeProjectRef } from "@t3tools/client-runtime/environment";
import {
  isAtomCommandInterrupted,
  settlePromise,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import {
  AuthOrchestrationOperateScope,
  type ContextMenuItem,
  type ContextMenuSource,
  type EnvironmentId,
  type EnvironmentMachineKind,
} from "@t3tools/contracts";
import { useParams } from "@tanstack/react-router";
import { Atom } from "effect/reactivity";
import { useState, type MouseEvent as ReactMouseEvent } from "react";

import {
  type EnvironmentOption,
  resolveLockedWorkspaceLabel,
  shouldShowEnvironmentIndicator,
} from "../../components/BranchToolbar.logic";
import { resolveRenameCommit } from "../../components/chat/ChatHeader";
import { useOwnsChatWindowInput } from "../../components/chat/chatWindowInput";
import { canShareWithGuestAtom } from "../../components/chat/guestShareAvailability";
import { openThreadFind } from "../../components/chat/threadFindStore";
import type { ProjectFaviconProject } from "../../components/ProjectFavicon";
import { isTrailingDoubleClick } from "../../components/Sidebar.logic";
import { contextMenuSourceOf } from "../../contextMenuSource";
import { readLocalApi } from "../../localApi";
import type {
  ThreadActionMenuId,
  ThreadActionMenuState,
} from "../../components/threadActionMenu.logic";
import { toastManager } from "../../components/ui/toast";
import { useLogicalProjectEnvironments } from "../../hooks/useLogicalProjectEnvironments";
import { useNewThreadHandler } from "../../hooks/useHandleNewThread";
import { useClientSettings } from "../../hooks/useSettings";
import { useThreadActionMenu } from "../../hooks/useThreadActionMenu";
import { shortcutLabelForCommand } from "../../keybindings";
import { useProject, useQuietThreadShell } from "../../state/entities";
import { primaryServerKeybindingsAtom, serverEnvironment } from "../../state/server";
import { readEnvironmentScope, useEnvironmentScope } from "../../state/session";
import { threadEnvironment } from "../../state/threads";
import { useOrchestrationCommand } from "../../state/use-orchestration-command";
import { paneShowing, type CellRef } from "../tabs/layout";
import { readWorkspace } from "../tabs/store";
import { windowsBridge } from "../windows/bridge";
import { revealElsewhere, shownElsewhere } from "../windows/elsewhere";
import { gatherOrPutBack } from "../windows/gatherWindows";
import { bringCellHere, mergeIntoMainWindow, popOutCell, useWindowRole } from "../windows/popout";
import { threadRefOf } from "./routes";

export { EnvironmentMachineIcon } from "../../components/EnvironmentMachineIcon";
export { contextMenuSourceOf, openContextMenuFromKeyboard } from "../../contextMenuSource";
export type { ContextMenuSource } from "@t3tools/contracts";

/** Why a chat's new title wasn't applied: it isn't loaded here, or this window may not change it. */
const CANT_RENAME_CELL = "Can't rename this Cell here";

/**
 * Renames the chat as upstream's header does: an empty title is refused with a word, the same
 * title does nothing, a failure says so; every window takes the new title from the thread.
 * `commitRename` says why when it couldn't apply the title at all (chat not loaded here, or
 * this window may not change it), so what was typed isn't dropped unsaid.
 */
function useCellRename(cell: CellRef | null) {
  const threadRef = cell ? threadRefOf(cell) : null;
  const shell = useQuietThreadShell(threadRef);
  const canOperate = useEnvironmentScope(
    shell?.environmentId ?? null,
    AuthOrchestrationOperateScope,
  );
  const updateThreadMetadata = useOrchestrationCommand(threadEnvironment.updateMetadata, {
    reportFailure: false,
  });
  const commitRename = (title: string): string | undefined => {
    if (!shell || !readEnvironmentScope(shell.environmentId, AuthOrchestrationOperateScope)) {
      return CANT_RENAME_CELL;
    }
    const resolution = resolveRenameCommit({ title, originalTitle: shell.title });
    if (resolution.action === "reject-empty") {
      toastManager.add({ type: "warning", title: "Cell title cannot be empty" });
      return undefined;
    }
    if (resolution.action === "noop") return undefined;
    void updateThreadMetadata({
      environmentId: shell.environmentId,
      input: { threadId: shell.id, title: resolution.title },
    }).then((result) => {
      if (result._tag === "Failure" && !isAtomCommandInterrupted(result)) {
        const error = squashAtomCommandFailure(result);
        toastManager.add({
          type: "error",
          title: "Failed to rename Cell",
          description: error instanceof Error ? error.message : "An error occurred.",
        });
      }
    });
    return undefined;
  };
  return { shell, canRename: canOperate && shell !== null, commitRename };
}

const NO_CHAT = Atom.make(false);
const NO_CONFIG = Atom.make(null);

/**
 * The chat's thread menu and rename, as upstream's header gives them from
 * its title: a click opens the menu under what was clicked, a double-click
 * renames, a right-click opens the menu at the pointer.
 */
export function useCellThreadMenu(cell: CellRef | null) {
  const { shell, canRename, commitRename: rename } = useCellRename(cell);
  const [renamingKey, setRenamingKey] = useState<string | null>(null);
  const key = shell ? `${shell.environmentId}:${shell.id}` : null;
  const renaming = canRename && key !== null && renamingKey === key;

  const startRename = () => {
    if (!shell || !readEnvironmentScope(shell.environmentId, AuthOrchestrationOperateScope)) return;
    setRenamingKey(`${shell.environmentId}:${shell.id}`);
  };
  const cancelRename = () => setRenamingKey(null);
  const commitRename = (title: string): string | undefined => {
    const refused = rename(title);
    if (refused === undefined) setRenamingKey(null);
    return refused;
  };

  const ownsInput = useOwnsChatWindowInput();
  const { openMenu, closeMenu } = useCellActionMenu(cell, startRename, ownsInput);
  /** Opens the menu under the clicked element, as upstream's header does. */
  const onClick = (event: ReactMouseEvent<HTMLElement>) => {
    if (isTrailingDoubleClick(event.detail)) return;
    const rect = event.currentTarget.getBoundingClientRect();
    openMenu({ x: rect.left, y: rect.bottom + 4 }, contextMenuSourceOf(event));
  };
  // A native menu takes the second click, so only the in-page menu lets a double-click reach here.
  const onDoubleClick = (event: ReactMouseEvent<HTMLElement>) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    closeMenu();
    startRename();
  };
  const onContextMenu = (event: ReactMouseEvent<HTMLElement>) => {
    if (renaming || !shell) return;
    event.preventDefault();
    openMenu({ x: event.clientX, y: event.clientY }, contextMenuSourceOf(event));
  };

  return {
    title: shell?.title ?? null,
    renaming,
    onClick,
    onDoubleClick: canRename ? onDoubleClick : undefined,
    onContextMenu,
    commitRename,
    cancelRename,
  };
}

type WindowMenuId =
  | "stemcells-popout"
  | "stemcells-show-window"
  | "stemcells-bring-here"
  | "stemcells-merge-main"
  | "stemcells-gather-windows";

function withWindowActions(
  items: ReadonlyArray<ContextMenuItem<ThreadActionMenuId>>,
  windowItems: ReadonlyArray<ContextMenuItem<WindowMenuId>>,
): ReadonlyArray<ContextMenuItem<ThreadActionMenuId | WindowMenuId>> {
  if (windowItems.length === 0) return items;
  const findIndex = items.findIndex((item) => item.id === "find");
  const at = findIndex === -1 ? 0 : findIndex + 1;
  return [...items.slice(0, at), ...windowItems, ...items.slice(at)];
}

/**
 * Upstream's thread menu for a chat, with what its header offers: "Share with guest" where the
 * environment shares, "Find in thread" for a sent chat on a server that finds, and Stemcells'
 * native window pop-out / merge actions in the desktop app.
 */
function useCellActionMenu(
  cell: CellRef | null,
  onStartRename: () => void,
  showShortcuts: boolean,
) {
  const threadRef = cell ? threadRefOf(cell) : null;
  const shell = useQuietThreadShell(threadRef);
  const project = useProject(shell ? scopeProjectRef(shell.environmentId, shell.projectId) : null);
  const canShareWithGuest = useAtomValue(
    threadRef ? canShareWithGuestAtom(threadRef.environmentId) : NO_CHAT,
  );
  const serverConfig = useAtomValue(
    threadRef ? serverEnvironment.configValueAtom(threadRef.environmentId) : NO_CONFIG,
  );
  const canFind = shell !== null && serverConfig?.threadFind === true;
  const keybindings = useAtomValue(primaryServerKeybindingsAtom);
  const shortcutLabel: ThreadActionMenuState["shortcutLabel"] = showShortcuts
    ? (command) => shortcutLabelForCommand(keybindings, command)
    : undefined;
  const role = useWindowRole();
  const base = useThreadActionMenu({
    threadRef: shell ? threadRef : null,
    projectCwd: project?.workspaceRoot ?? null,
    onStartRename,
    onFind: canFind ? (ref) => openThreadFind(scopedThreadKey(ref)) : undefined,
    canShareWithGuest,
    shortcutLabel,
  });

  const openMenu = (position: { x: number; y: number }, source?: ContextMenuSource) => {
    if (!windowsBridge() || cell === null || cell.draftId !== null) {
      base.openMenu(position, source);
      return;
    }
    void (async () => {
      const api = readLocalApi();
      if (!api) return;
      const menu = base.readMenu(shortcutLabel);
      if (!menu) {
        base.openMenu(position, source);
        return;
      }
      const elsewhere = shownElsewhere(cell) !== null;
      const inThisWindow = paneShowing(readWorkspace(), cell) !== null;
      const windowItems: Array<ContextMenuItem<WindowMenuId>> = [];
      if (elsewhere) {
        windowItems.push(
          {
            id: "stemcells-show-window",
            label: "Show window",
            icon: "square-arrow-out-up-right",
          },
          {
            id: "stemcells-bring-here",
            label: "Bring into this window",
            icon: "square-arrow-down-left",
          },
        );
      } else if (inThisWindow && role.many && !role.isLead) {
        windowItems.push(
          {
            id: "stemcells-merge-main",
            label: "Merge into main window",
            icon: "square-arrow-down-left",
          },
          {
            id: "stemcells-gather-windows",
            label: "Gather all windows here",
            icon: "square-arrow-down-left",
          },
        );
      } else {
        windowItems.push({
          id: "stemcells-popout",
          label: "Open in new window",
          icon: "square-arrow-out-up-right",
        });
        if (role.many) {
          windowItems.push({
            id: "stemcells-gather-windows",
            label: "Gather windows",
            icon: "square-arrow-down-left",
          });
        }
      }
      const items = withWindowActions(menu.items, windowItems);
      const clicked = await settlePromise(() => api.contextMenu.show(items, position, source));
      if (clicked._tag === "Failure" || clicked.value === null) return;
      switch (clicked.value) {
        case "stemcells-popout":
          void popOutCell(cell);
          return;
        case "stemcells-show-window":
          revealElsewhere(cell);
          return;
        case "stemcells-bring-here":
          void bringCellHere(cell);
          return;
        case "stemcells-merge-main":
          void mergeIntoMainWindow();
          return;
        case "stemcells-gather-windows":
          void gatherOrPutBack();
          return;
        default:
          await menu.run(clicked.value);
      }
    })();
  };

  return { openMenu, closeMenu: base.closeMenu };
}

/**
 * A row's menu, as upstream's sidebar opens its thread rows' on a right-click: the thread's menu
 * at a point, for `cell`, Rename handed to `onStartRename`. Null until the chat is loaded here.
 */
export function useCellMenuAt(
  cell: CellRef | null,
  onStartRename: () => void,
): ((position: { x: number; y: number }, source: ContextMenuSource) => void) | null {
  const shell = useQuietThreadShell(cell ? threadRefOf(cell) : null);
  const active = useParams({
    strict: false,
    select: (params) =>
      cell !== null &&
      params.environmentId === cell.environmentId &&
      params.threadId === cell.threadId,
  });
  const { openMenu } = useCellActionMenu(cell, onStartRename, active);
  return shell ? openMenu : null;
}

/** Renames a chat from somewhere other than its header (a row): the title and the commit. */
export function useCellRenaming(cell: CellRef): {
  readonly title: string | null;
  readonly commitRename: (title: string) => string | undefined;
} {
  const { shell, commitRename } = useCellRename(cell);
  return { title: shell?.title ?? null, commitRename };
}

/**
 * The chat's project, for its mark and for starting a new chat in it, as
 * upstream's header does from the project's name. Null while the chat is a
 * draft.
 */
export function useCellProject(cell: CellRef | null): {
  readonly record: ProjectFaviconProject;
  readonly startNewChat: () => void;
} | null {
  const shell = useQuietThreadShell(cell ? threadRefOf(cell) : null);
  const projectRef = shell ? scopeProjectRef(shell.environmentId, shell.projectId) : null;
  const project = useProject(projectRef);
  const handleNewThread = useNewThreadHandler();
  if (project === null || projectRef === null) return null;
  return { record: project, startNewChat: () => void handleNewThread(projectRef) };
}

/** The chat a subagent's chat was started from, as upstream's header links it. */
export function useCellParent(cell: CellRef | null): {
  readonly cell: CellRef;
  readonly title: string;
} | null {
  const shell = useQuietThreadShell(cell ? threadRefOf(cell) : null);
  const parentId =
    shell?.lineage.relationshipToParent === "subagent" ? shell.lineage.parentThreadId : null;
  const parentCell =
    shell && parentId
      ? { environmentId: shell.environmentId, threadId: parentId, draftId: null }
      : null;
  const parent = useQuietThreadShell(parentCell ? threadRefOf(parentCell) : null);
  if (parentCell === null) return null;
  return { cell: parentCell, title: parent?.title ?? "Parent Cell" };
}

/** Where a chat runs, as the line marks it. */
export interface RunsOn {
  readonly machine: { readonly kind: EnvironmentMachineKind; readonly label: string } | null;
  readonly worktree: { readonly label: string; readonly branch: string | null } | null;
}

/**
 * Where a sent chat runs, where upstream's context strip would say it: the machine when
 * upstream would name it (another machine's, or the project is on several), and a worktree, in
 * upstream's words. Nothing for the project's own checkout here. Null while the person keeps
 * upstream's strip under every chat, which says it there.
 */
export function useCellRunsOn(cell: CellRef | null): RunsOn | null {
  const shell = useQuietThreadShell(cell ? threadRefOf(cell) : null);
  const project = useProject(shell ? scopeProjectRef(shell.environmentId, shell.projectId) : null);
  const environments = useLogicalProjectEnvironments(project, false);
  const stripKept = useClientSettings((settings) => settings.persistComposerContextStrip);
  return shell === null || stripKept ? null : runsOnOf(shell, environments);
}

/** `useCellRunsOn`'s answer, from the chat and the machines its project is on. */
export function runsOnOf(
  chat: {
    readonly environmentId: EnvironmentId;
    readonly worktreePath: string | null;
    readonly branch: string | null;
  },
  environments: ReadonlyArray<EnvironmentOption>,
): RunsOn | null {
  const environment = environments.find((env) => env.environmentId === chat.environmentId) ?? null;
  const machine =
    environment &&
    shouldShowEnvironmentIndicator({
      activeEnvironment: environment,
      canPickEnvironment: environments.length > 1,
    })
      ? { kind: environment.machine, label: environment.label }
      : null;
  const worktree = chat.worktreePath
    ? { label: resolveLockedWorkspaceLabel(chat.worktreePath, "worktree"), branch: chat.branch }
    : null;
  return machine || worktree ? { machine, worktree } : null;
}
