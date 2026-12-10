import {
  Fragment,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  use,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { flushSync } from "react-dom";

import { AskiButton, useAskiSide } from "../aski/AskiButton";
import { AskiKeeper, AskiPane } from "../aski/AskiPane";
import { AskiMomentWatch } from "../aski/moments/AskiMomentWatch";
import { CollectionWatch } from "../collection/CollectionWatch";
import { EnvSlotHost, LineSlotHost } from "../composer/LineSlotHost";
import { ComposerStashSlot } from "../composer/slot";
import { AskiSpawn } from "../aski/AskiSpawn";
import { PlanRunner } from "../aski/plan/PlanRunner";
import { showAskiStays } from "../aski/stays";
import { useAskiTabOn } from "../aski/tabSwitch";
import { showMarksWhileScrolling } from "../scrollIndicator/scrollIndicator";
import { growSides } from "../split/grow";
import { Separator, type Axis } from "../split/Separator";
import { raiseSlate } from "../surfaces/awake";
import { inboxOpened } from "../inbox/useInbox";
import { useSettleAtOnce } from "../needs/live";
import { readNeeds } from "../needs/stream";
import { bringRowIntoView, readColumnLine, setColumnAim, useColumnLine } from "../rail/columnLine";
import { startOpeningCell } from "../upstream/column";
import { readCellSettled } from "../upstream/thread";
import type { AskiChat } from "../upstream/aski";
import { ChatPaneView, ChatsInBackground, useCellPresence, useOpenNewCell } from "../upstream/chat";
import { PanelMaximizedContext } from "../upstream/chatPanel";
import { dropLeftDraft, fileDraftUnderPane, useCellForRoute } from "../upstream/drafts";
import "../upstream/firstProjectFacts";
import "../work/startQuietWork";
import { usePrimaryEnvironmentId } from "../upstream/needs";
import type { NewCellScope } from "../upstream/newCellProject";
import { useIsIndexRoute, useNavigateToCell, type ThreadRouteTarget } from "../upstream/routes";
import { useSettleCell } from "../upstream/settle";
import { useDetailsClosedAtFirst } from "../upstream/threadDetails";
import { cn, Empty, EmptyDescription, EmptyHeader, EmptyTitle, SidebarInset } from "../upstream/ui";
import { seatAskiHere } from "../windows/askiHome";
import { ChatCarry, useCarriedPane } from "../windows/ChatCarry";
import { askiElsewhere, revealElsewhere, useAskiElsewhere } from "../windows/elsewhere";
import { bringAskiHere } from "../windows/joinWindow";
import { landHere, useLandsNewChats } from "../windows/landing";
import { OneChatBand } from "../windows/OneChatBand";
import { useClosesSettledCells } from "../windows/settling";
import { WindowsKeeper } from "../windows/WindowsKeeper";
import { EmptyWorkbenchClose, Look } from "../workbench/LookFrame";
import { afterPaint } from "./afterPaint";
import { useRing } from "./arrival";
import { SettledComeBack, useLeavesWhenSettled } from "./SettledPanes";
import { keepLeft, leaveSlate, settlesOnClose, type Left } from "./settled";
import {
  addPaneOutsideAski,
  ASKI_TAB_ID,
  askiCellOf,
  withoutAski,
  closeTabUnlessAski,
  isAskiTab,
  moveTabAfterAski,
  openBesideOutsideAski,
  seatAski,
  splitDownOutsideAski,
  splitRightOutsideAski,
} from "./askiTab";
import { DropWash } from "./DropWash";
import { cellPlaces } from "./cellPlaces";
import {
  provideCellBeside,
  provideCellHere,
  provideCellPlaces,
  provideNewCellPane,
  provideNewCellTab,
} from "./commands";
import {
  activateTab,
  activeTab,
  closePane,
  evenOut,
  findPane,
  focusedPane,
  focusPane,
  holdsOnePane,
  MIN_COLUMN_WIDTH,
  MIN_PANE_HEIGHT,
  nameTab,
  openTab,
  panesOf,
  paneShowing,
  resizePair,
  rowFloor,
  sameChat,
  setCell,
  sharesOf,
  showRoute,
  staysOnIndex,
  type CellRef,
  type Column,
  type Pane,
  type Tab,
  type Workspace,
} from "./layout";
import { keepEnd } from "./keepEnd";
import { holdTranscriptsStill } from "./stillTranscripts";
import { newCellTab, newCellTaken, takeNewCell, type NewCell } from "./newCell";
import { CellPill, PaneButtons, PaneGrip } from "./PaneButtons";
import { PaneCellContext, PaneComposerContext } from "./paneCell";
import { newIds, readWorkspace, updateWorkspace, useWorkspaceStore } from "./store";
import { PagerPage, TabPager } from "./TabPager";
import { watchFlights } from "../surfaces/flight";
import { TabStrip } from "./TabStrip";
import { useMountedPages } from "./useMountedPages";
import { useNewCell } from "./useNewCell";
import { focusedAlone, frontCellTab, showInFront, useOneChat } from "./oneChat";
import {
  cellPageId,
  neighborCellsOf,
  nextCellAfterSettle,
  oneChatPageStrip,
  oneChatPaneId,
  oneChatTabOf,
  parseCellPageId,
  recordOneChatVisit,
  useOneChatVisited,
} from "./oneChatStrip";
import { useWorkspaceKeys } from "./useWorkspaceKeys";
import "../tokens/stemcells.css";
import "./workspace.css";

function routeKey(cell: CellRef): string {
  return `${cell.environmentId}/${cell.threadId}/${cell.draftId ?? ""}`;
}

function cellsOf(workspace: Workspace): CellRef[] {
  return workspace.tabs.flatMap((tab) => panesOf(tab).flatMap((pane) => pane.cell ?? []));
}

/** Whether `cell` is the new Cell's draft. */
function isNewCellDraft(cell: CellRef, newCell: NewCell | null): boolean {
  return newCell !== null && cell.draftId !== null && cell.draftId === newCell.cell.draftId;
}

/**
 * The chat area as tabs of panes. The URL names the focused pane's chat: going to a chat fills
 * the focused pane, or focuses the pane already showing it; focusing a pane routes to its chat.
 * `target` is the route's chat; `fallback` is upstream's page for routes without one.
 */
/**
 * `background` is set while Settings or Usage is open over the workspace:
 * upstream keeps its thread mounted and inert under them, and so the
 * workspace keeps its chats, hearing no keys.
 */
export function CellWorkspace(props: {
  target: ThreadRouteTarget | null;
  fallback: ReactNode;
  background?: boolean;
}) {
  const workspace = useWorkspaceStore((store) => store.workspace);
  const takenRoute = useWorkspaceStore((store) => store.takenRoute);
  const visited = useWorkspaceStore((store) => store.visited);
  const newCell = useWorkspaceStore((store) => store.newCell);
  // A turn lights its tab and sets its page off at once. The stage changes hands once that
  // has drawn, with what it costs (two pages restyled, the focus, a page mounted), and the
  // route after that: none of it holds up the turn the person sees.
  const [stagedPageId, setStagedPageId] = useState<string | null>(workspace.activeTabId);
  // The last few chats visited in One chat, most recent first: their pages stay mounted.
  const oneChatVisited = useOneChatVisited();
  // Non-swipe One chat turns (sidebar click, column keys, ⌘W) cut instead of sliding sideways.
  const cutPageRef = useRef<string | null>(null);
  // The page a swipe is headed for, and the tab that was active when it was: its tab lights
  // as the strip commits to it, not when it has landed.
  const [aim, setAim] = useState<{ readonly tab: string; readonly under: string | null } | null>(
    null,
  );
  const routeCell = useCellForRoute(props.target);
  const isIndexRoute = useIsIndexRoute();
  const navigateToCell = useNavigateToCell();
  const openNewCell = useOpenNewCell();
  useLandsNewChats();
  useClosesSettledCells();
  const gridRef = useRef<HTMLDivElement>(null);
  const tab = activeTab(workspace);
  const focused = focusedPane(workspace);
  const focusedPresence = useCellPresence(focused?.cell ?? null);
  const [askiChat, setAskiChat] = useState<AskiChat>({ status: "starting" });
  // Aski's tab is the person's to turn on (Settings › Aski); off, it leaves the strip.
  const askiOn = useAskiTabOn();
  // One chat (the default) or Panes (`oneChat.ts`): one chat lands in place of the one in front.
  const oneChat = useOneChat();
  const columnLine = useColumnLine();
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- The switch lives in local storage, outside the workspace store: off, Aski's stored tab goes.
  useEffect(() => {
    if (!askiOn) updateWorkspace(withoutAski);
  }, [askiOn]);
  // A swipe grants no user activation the way a click or a key does, so it
  // is counted here: either means the person has acted since the app opened.
  const swiped = useRef(false);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Note the first wheel as acting; remove the listener on unmount.
  useEffect(() => {
    const onWheel = () => {
      swiped.current = true;
    };
    window.addEventListener("wheel", onWheel, { passive: true, once: true });
    return () => window.removeEventListener("wheel", onWheel);
  }, []);
  // A surface flies between its card and the workbench (stemcells/surfaces).
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Watch surface flights for the workspace's life.
  useEffect(() => watchFlights(), []);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Clear any swipe highlight on unmount.
  useEffect(() => () => setColumnAim(null), []);
  const newTabRef = useRef<HTMLDivElement>(null);
  const newCellIsTaken = newCellTaken(workspace, newCell);
  const lastTabOnStage =
    workspace.tabs.length > 0 && workspace.tabs.at(-1)?.id === workspace.activeTabId;
  const newCellMotion = useNewCell(!oneChat && lastTabOnStage && !newCellIsTaken).motion;
  const askiAway = useAskiElsewhere();
  // Aski's tab on its way here from another window: its page holds the
  // stage meanwhile, so the strip doesn't slide back while the move lands.
  const [askiComing, setAskiComing] = useState(false);
  // From here on, a browser off stage sleeps until it is wanted (`awake.ts`).
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Raise the slate once, before the workspace's first paint.
  useLayoutEffect(raiseSlate, []);

  const askiTab = askiOn ? (workspace.tabs.find(isAskiTab) ?? null) : null;
  // Aski's page is first in every window. Held by another, it shows Aski's
  // chat as it stands there, and turning to it brings Aski here.
  const askiVisiting = askiOn && askiTab === null ? askiAway : null;
  const askiShown = askiTab ?? askiVisiting;
  const frontTab = oneChat ? frontCellTab(workspace, visited) : null;
  const frontCell =
    frontTab === null
      ? null
      : (panesOf(frontTab).find((pane) => pane.id === frontTab.focusedPaneId)?.cell ?? null);
  const oneChatStrip = oneChat
    ? oneChatPageStrip({
        askiId: askiShown ? ASKI_TAB_ID : null,
        activeIsAski: workspace.activeTabId === ASKI_TAB_ID,
        frontCell,
        lineCells: columnLine.cells,
        fallbackTabId: tab?.id ?? null,
      })
    : null;
  const activePageId = oneChat
    ? askiVisiting && askiComing
      ? ASKI_TAB_ID
      : (oneChatStrip?.activePageId ?? workspace.activeTabId)
    : workspace.activeTabId;

  const routeToFocused = () => {
    const cell = focusedPane(readWorkspace())?.cell;
    if (cell) navigateToCell(cell, { replace: true });
  };
  // A plain update, not a deferred value: React starts a deferred render over for every urgent
  // one, and with chats streaming the stage changed hands seconds after its tab had lit.
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Hand the stage to the active page once the turn to it has drawn.
  useEffect(() => {
    if (stagedPageId === activePageId) return;
    // Rendered there and then: React's own task would wait in line again.
    return afterPaint(() => flushSync(() => setStagedPageId(activePageId)));
  }, [stagedPageId, activePageId]);
  // A turn's route follows the hand-over, once the staged chat has taken its focus: every
  // mounted chat renders on a route change, and the caret would wait behind them.
  const routeDue = useRef(false);
  const goToStaged = useEffectEvent(routeToFocused);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Route to the focused Cell once the stage has reached the page turned to.
  useEffect(() => {
    if (!routeDue.current || stagedPageId !== activePageId) return;
    return afterPaint(() => {
      routeDue.current = false;
      goToStaged();
      setColumnAim(null);
    });
  }, [stagedPageId, activePageId]);
  // Warm adjacent chats' thread snapshots immediately so even a quick swipe before idle pre-mount lands warm.
  const warmCells = oneChatStrip
    ? neighborCellsOf(oneChatStrip.pageIds, activePageId, oneChatStrip.cellsByPageId)
    : [];
  const warmKey = warmCells.map((cell) => `${cell.environmentId}/${cell.threadId}`).join("\n");
  const warmNeighbors = useEffectEvent(() => {
    for (const cell of warmCells) startOpeningCell(cell);
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Warm neighboring Cells' snapshots when the active chat or its neighbors change.
  useEffect(() => {
    if (warmKey !== "") warmNeighbors();
  }, [warmKey]);

  /** Brings Aski here if another window holds it; false when it doesn't. */
  const bringAski = (cell?: CellRef): boolean => {
    const away = askiElsewhere();
    const awayCell = away ? panesOf(away)[0]?.cell : undefined;
    if (!awayCell || (cell && !sameChat(cell, awayCell))) return false;
    // The window takes the move's workspace before the commit answers.
    void bringAskiHere().then(() => setAskiComing(false));
    return true;
  };

  const onRoute = useEffectEvent((cell: CellRef) => {
    // A chat lives in one place: open in another window, that window comes
    // forward, and this one stays on its own chat. Aski comes here instead.
    if (bringAski(cell) || revealElsewhere(cell)) {
      routeToFocused();
      return;
    }
    // The new Cell's draft, routed to (a reload, the sidebar): its tab is taken.
    // One chat has no new Cell's tab: its draft lands in front as any chat does.
    const routedNewCell = useWorkspaceStore.getState().newCell;
    const ofNewCell = !oneChat && isNewCellDraft(cell, routedNewCell);
    if (oneChat) {
      const currentFocused = focusedPane(readWorkspace())?.cell ?? null;
      const nextPageId = cellPageId(cell);
      if (currentFocused === null || !sameChat(currentFocused, cell)) {
        cutPageRef.current = nextPageId;
        setColumnAim(null);
      }
      recordOneChatVisit(nextPageId, oneChatStrip?.pageIds ?? [nextPageId]);
    }
    updateWorkspace((current) =>
      ofNewCell && routedNewCell !== null
        ? takeNewCell(current, routedNewCell)
        : showRoute(
            current,
            cell,
            newIds(),
            oneChat ? showInFront(useWorkspaceStore.getState().visited) : landHere,
          ),
    );
    useWorkspaceStore.setState({ takenRoute: routeKey(cell) });
    const holder = paneShowing(readWorkspace(), cell);
    // The new Cell's draft stays under its own key until it is sent.
    if (holder && cell.draftId !== null && !ofNewCell) {
      fileDraftUnderPane(cell.draftId, holder.pane.id);
    }
    // A draft sent in a pane the user has since left routes to its thread;
    // the route goes back to the pane the user is in.
    const nowFocused = focusedPane(readWorkspace())?.cell;
    if (nowFocused && !sameChat(nowFocused, cell)) routeToFocused();
  });
  const routeEnvironmentId = routeCell?.environmentId ?? null;
  const routeThreadId = routeCell?.threadId ?? null;
  const routeDraftId = routeCell?.draftId ?? null;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Fill or focus a pane when the router names a new chat.
  useEffect(() => {
    if (routeEnvironmentId === null || routeThreadId === null) return;
    onRoute({ environmentId: routeEnvironmentId, threadId: routeThreadId, draftId: routeDraftId });
  }, [routeEnvironmentId, routeThreadId, routeDraftId]);

  // On the index route, go back to the focused Cell if it still exists (else `staysOnIndex`).
  const returnToFocused =
    props.target === null && isIndexRoute && focusedPresence.liveness === "alive";
  const goToFocused = useEffectEvent(routeToFocused);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Route back to the focused Cell once the index route shows.
  useEffect(() => {
    if (returnToFocused) goToFocused();
  }, [returnToFocused]);

  // A draft that left every pane goes too, unless something was written in
  // it. The new Cell's stays, for the next swipe past the last tab. One a
  // move took to another window hasn't left.
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Drop drafts that left every pane; unsubscribe on unmount.
  useEffect(
    () =>
      useWorkspaceStore.subscribe((state, previous) => {
        if (state.moved) return;
        const kept = cellsOf(state.workspace);
        for (const cell of cellsOf(previous.workspace)) {
          if (kept.some((other) => sameChat(other, cell))) continue;
          if (isNewCellDraft(cell, state.newCell) || isNewCellDraft(cell, previous.newCell)) {
            continue;
          }
          dropLeftDraft(cell);
        }
      }),
    [],
  );

  const focusPaneAndRoute = (paneId: string) => {
    updateWorkspace((current) => focusPane(current, paneId));
    routeToFocused();
  };

  const activateTabAndRoute = (tabId: string) => {
    const askiComes = tabId === ASKI_TAB_ID && !readWorkspace().tabs.some(isAskiTab) && bringAski();
    setAskiComing(askiComes);
    if (askiComes) return;
    // The new Cell's page, gone to: its tab is taken, and the route goes to its draft.
    const current = useWorkspaceStore.getState().newCell;
    updateWorkspace((latest) =>
      current !== null && tabId === current.ids.tab
        ? takeNewCell(latest, current)
        : activateTab(latest, tabId),
    );
    // The tab on stage already (its own tab clicked): nothing is handed over, so route now.
    const latest = readWorkspace();
    const nextPageId = oneChat
      ? latest.activeTabId === ASKI_TAB_ID
        ? ASKI_TAB_ID
        : (() => {
            const focusedCell = focusedPane(latest)?.cell;
            return focusedCell ? cellPageId(focusedCell) : latest.activeTabId;
          })()
      : latest.activeTabId;
    if (nextPageId === stagedPageId) routeToFocused();
    else routeDue.current = true;
  };

  /** Turns to a page a swipe landed on: a Cell in One chat, or a tab in Panes. */
  const turnToPage = (pageId: string) => {
    if (!oneChat) {
      activateTabAndRoute(pageId);
      return;
    }
    if (pageId === ASKI_TAB_ID) {
      setColumnAim(null);
      activateTabAndRoute(ASKI_TAB_ID);
      return;
    }
    const mapped = oneChatStrip?.cellsByPageId.get(pageId);
    const parsed = mapped === undefined ? parseCellPageId(pageId) : null;
    const cell: CellRef | null = mapped ?? (parsed === null ? null : { ...parsed, draftId: null });
    if (cell === null) return;
    recordOneChatVisit(pageId, oneChatStrip?.pageIds ?? [pageId]);
    updateWorkspace((latest) =>
      showRoute(latest, cell, newIds(), showInFront(useWorkspaceStore.getState().visited)),
    );
    const currentLine = readColumnLine();
    if (currentLine.stage === "needs") inboxOpened(cell.threadId);
    bringRowIntoView(currentLine.stage, cell.threadId);
    if (pageId === stagedPageId) {
      routeToFocused();
      setColumnAim(null);
    } else {
      routeDue.current = true;
    }
  };

  const closeTabAndRoute = (tabId: string) => {
    const before = readWorkspace();
    updateWorkspace((current) => closeTabUnlessAski(current, tabId));
    if (activeTab(readWorkspace())?.id !== activeTab(before)?.id) routeToFocused();
  };

  /**
   * Adds an empty pane (or tab) and opens a new Cell into it through upstream's new thread, in
   * `scope`'s project when given.
   */
  const openCellNow = async (
    change: (current: Workspace) => Workspace,
    scope: NewCellScope | null,
  ) => {
    const previousPaneId = focusedPane(readWorkspace())?.id ?? null;
    updateWorkspace(change);
    const paneId = focusedPane(readWorkspace())?.id;
    if (!paneId) return;
    const cell = await openNewCell(scope).catch(() => null);
    const current = readWorkspace();
    const stillEmpty = findPane(current, (pane) => pane.id === paneId)?.pane.cell === null;
    if (!cell) {
      // Nothing opened (no project, or the user went elsewhere): the empty pane goes.
      if (stillEmpty) {
        updateWorkspace((latest) => {
          const closed = closePane(latest, paneId);
          return previousPaneId ? focusPane(closed, previousPaneId) : closed;
        });
      }
      return;
    }
    if (stillEmpty && !paneShowing(current, cell)) {
      updateWorkspace((latest) => setCell(latest, paneId, cell));
    }
    if (cell.draftId !== null) fileDraftUnderPane(cell.draftId, paneId);
  };
  // One at a time: upstream's new thread gives up when the route moves while
  // it works, so a second ⌘T pressed meanwhile waits for the first.
  const openQueue = useRef(Promise.resolve());
  const openCellInto = (
    change: (current: Workspace) => Workspace,
    scope: NewCellScope | null = null,
  ) => {
    openQueue.current = openQueue.current.then(() => openCellNow(change, scope));
  };

  const inAskiTab = () => isAskiTab(activeTab(readWorkspace()));

  // The page's, not the grid's: a new pane takes focus, which gives back an open workbench's share.
  const gridWidth = () => gridRef.current?.parentElement?.clientWidth ?? window.innerWidth;

  const openNewTab = () => openCellInto((current) => openTab(current, newIds(), null));
  const provideNewTab = useEffectEvent(openNewTab);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Provide the new-tab command while mounted.
  useEffect(() => provideNewCellTab(() => provideNewTab()), []);

  const openNewPane = (scope: NewCellScope | null = null) => {
    // One chat: upstream's new thread, whose route lands it in front.
    if (oneChat) {
      openQueue.current = openQueue.current.then(() =>
        openNewCell(scope).then(
          () => undefined,
          () => undefined,
        ),
      );
      return;
    }
    openCellInto((current) => addPaneOutsideAski(current, newIds(), gridWidth()), scope);
  };
  const provideNewPane = useEffectEvent(openNewPane);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Provide the new-pane command while mounted.
  useEffect(() => provideNewCellPane((scope) => provideNewPane(scope)), []);

  const openBeside = (cell: CellRef) => {
    // One chat: it comes in front, as any chat routed to does.
    if (oneChat) return navigateToCell(cell);
    // A chat open in another window: that window comes forward. Aski comes here.
    if (bringAski(cell) || revealElsewhere(cell)) return;
    updateWorkspace((current) =>
      openBesideOutsideAski(current, cell, newIds(), gridWidth(), landHere),
    );
    routeToFocused();
  };
  const provideBeside = useEffectEvent(openBeside);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Provide the open-beside command while mounted.
  useEffect(() => provideCellBeside((cell) => provideBeside(cell)), []);

  /**
   * Input's next ask in the focused pane, in place of the chat there; a pane already showing it
   * takes focus instead. Aski's tab and a draft keep theirs: the chat opens as any does.
   */
  const openHere = (cell: CellRef) => {
    const workspace = readWorkspace();
    const holder = paneShowing(workspace, cell);
    if (holder) return focusPaneAndRoute(holder.pane.id);
    const focused = focusedPane(workspace);
    const tab = activeTab(workspace);
    if (!focused || !tab || isAskiTab(tab) || focused.cell?.draftId != null)
      return navigateToCell(cell);
    if (oneChat) {
      const nextPageId = cellPageId(cell);
      cutPageRef.current = nextPageId;
      setColumnAim(null);
      recordOneChatVisit(nextPageId, oneChatStrip?.pageIds ?? [nextPageId]);
    }
    updateWorkspace((current) => setCell(current, focused.id, cell));
    routeToFocused();
  };
  const provideHere = useEffectEvent(openHere);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Provide Input's open-here command while mounted.
  useEffect(() => provideCellHere((cell) => provideHere(cell)), []);

  const focusFromOutside = useEffectEvent(focusPaneAndRoute);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Provide where the Cells are while mounted.
  useEffect(() => provideCellPlaces(cellPlaces((paneId) => focusFromOutside(paneId))), []);

  /**
   * Aski's chat, once it exists, goes in Aski's tab, in the window that holds
   * it (stemcells/windows); the first time, the app opens on it.
   */
  const onAskiChat = (chat: AskiChat) => {
    setAskiChat(chat);
    if (chat.status !== "ready") return;
    seatAskiHere(readWorkspace(), () => {
      const before = readWorkspace();
      const acted = swiped.current || (navigator.userActivation?.hasBeenActive ?? false);
      updateWorkspace((current) => seatAski(current, chat.cell, newIds(), acted));
      // Turned to, or a new chat in front (New Aski): the route names Aski's chat.
      const was = askiCellOf(before);
      const changed = !isAskiTab(activeTab(before)) || !was || !sameChat(was, chat.cell);
      if (changed && isAskiTab(activeTab(readWorkspace()))) routeToFocused();
    });
  };

  const settleCell = useSettleCell();
  const settleAtOnce = useSettleAtOnce();
  const primaryEnvironmentId = usePrimaryEnvironmentId();
  /** Done and not settled, as the needs stream stands each Cell on this machine. */
  const landed = (cell: CellRef) =>
    cell.environmentId === primaryEnvironmentId &&
    readNeeds().cells?.some((each) => each.threadId === cell.threadId && each.stage === "done") ===
      true;

  /**
   * Closes a pane. A landed Cell's close settles it: the pane leaves as a
   * settle's does, so a Wake right after brings it back (`settled.ts`).
   */
  const closeOrSettle = (paneId: string) => {
    const cell = settlesOnClose(readWorkspace(), paneId, landed);
    if (cell === null) {
      updateWorkspace((current) => closePane(current, paneId));
      return;
    }
    const out: { left: Left | null } = { left: null };
    updateWorkspace((current) => {
      const next = leaveSlate(current, paneId, Date.now());
      out.left = next.left;
      return next.workspace;
    });
    if (out.left !== null) keepLeft(out.left);
    void settleCell(cell);
  };

  /** A pane's ×: closes it, and the route follows the pane focused after. */
  const closePaneAndRoute = (paneId: string) => {
    closeOrSettle(paneId);
    routeToFocused();
  };

  /**
   * Settles the focused non-draft thread at once (stopping it first if active) and advances to
   * the next Cell in the open column stage. Returns false if there is nothing active to settle.
   */
  const settleActiveCell = (): boolean => {
    const cell = focusedPane(readWorkspace())?.cell ?? null;
    if (cell === null || cell.draftId !== null) return false;
    if (readCellSettled(cell) === true) return false;
    const currentLine = readColumnLine();
    const next = nextCellAfterSettle(currentLine.cells, cell);
    void settleAtOnce(cell);
    if (next !== null) {
      const nextCell: CellRef = { ...next, draftId: null };
      const nextPageId = cellPageId(nextCell);
      if (oneChat) {
        cutPageRef.current = nextPageId;
        recordOneChatVisit(nextPageId, oneChatStrip?.pageIds ?? [nextPageId]);
        setColumnAim(null);
      }
      updateWorkspace((current) =>
        showRoute(current, nextCell, newIds(), showInFront(useWorkspaceStore.getState().visited)),
      );
      bringRowIntoView(currentLine.stage, nextCell.threadId);
      routeToFocused();
    }
    return true;
  };

  // Aski's button and ⌘.: the chat in front turned over to Aski and back.
  const askiSide = useAskiSide({
    on: askiOn && (workspace.tabs.some(isAskiTab) || askiAway !== null),
    aski: askiChat.status === "ready" ? askiChat.cell : null,
    workspace,
    background: props.background === true,
    onTurn: activateTabAndRoute,
  });

  useWorkspaceKeys(
    {
      toggleAski: askiSide.toggle,
      newCell: () => {
        openNewPane();
        return true;
      },
      closeTab: () => {
        const current = readWorkspace();
        if (oneChat) return false;
        if (!current.activeTabId || current.tabs.length < 2 || inAskiTab()) return false;
        closeTabAndRoute(current.activeTabId);
        return true;
      },
      splitRight: () => {
        if (oneChat || !focusedPane(readWorkspace()) || inAskiTab()) return false;
        const width = gridWidth();
        openCellInto((current) => splitRightOutsideAski(current, newIds(), width));
        return true;
      },
      splitDown: () => {
        if (oneChat || !focusedPane(readWorkspace()) || inAskiTab()) return false;
        openCellInto((current) => splitDownOutsideAski(current, newIds()));
        return true;
      },
      closePane: () => {
        const pane = focusedPane(readWorkspace());
        // Aski never closes, nor lets the key close the window under it.
        if (inAskiTab()) {
          showAskiStays();
          return true;
        }
        // In One chat, ⌘W settles the active thread (advancing to the next) and never closes the window.
        if (oneChat) {
          settleActiveCell();
          return true;
        }
        if (!pane) return false;
        // On the last pane of the last tab in Panes mode, ⌘W settles its thread instead of idling.
        if (holdsOnePane(readWorkspace())) return settleActiveCell();
        closePaneAndRoute(pane.id);
        return true;
      },
    },
    props.background !== true,
  );

  const cellTabs = askiTab
    ? workspace.tabs.filter((candidate) => candidate !== askiTab)
    : workspace.tabs;
  const stageId = askiVisiting && askiComing ? ASKI_TAB_ID : workspace.activeTabId;
  // The new Cell's page is the strip's last, taken or not.
  const workspaceTabIds = workspace.tabs.map((candidate) => candidate.id);
  const untakenNewCell = !oneChat && newCell !== null && !newCellIsTaken ? newCell : null;
  const tabIds = [
    ...(askiVisiting ? [ASKI_TAB_ID] : []),
    ...workspaceTabIds,
    ...(untakenNewCell ? [untakenNewCell.ids.tab] : []),
  ];
  const pagerIds = oneChatStrip ? oneChatStrip.pageIds : tabIds;
  const pagerActiveId = oneChatStrip
    ? (activePageId ?? tab?.id ?? null)
    : (stageId ?? tab?.id ?? null);
  const tabOf = (pageId: string): Tab | undefined => {
    if (oneChatStrip) {
      if (pageId === ASKI_TAB_ID) return askiShown ?? undefined;
      const cell = oneChatStrip.cellsByPageId.get(pageId);
      if (cell !== undefined) return oneChatTabOf(pageId, cell);
      return workspace.tabs.find((candidate) => candidate.id === pageId);
    }
    return (
      workspace.tabs.find((candidate) => candidate.id === pageId) ??
      (askiVisiting && pageId === ASKI_TAB_ID ? askiVisiting : undefined) ??
      (untakenNewCell && pageId === untakenNewCell.ids.tab ? newCellTab(untakenNewCell) : undefined)
    );
  };

  // The tab lit: the one a swipe under way is headed for, else the active one.
  const litId =
    aim !== null && aim.under === workspace.activeTabId && tabIds.includes(aim.tab)
      ? aim.tab
      : stageId;
  // The page on stage: the page the stage was last handed to, while it is still on the strip.
  const stagedId =
    stagedPageId !== null && pagerIds.includes(stagedPageId) ? stagedPageId : pagerActiveId;
  // Aski's page as another window holds it is never staged here: it mounts as it is turned to.
  const mounted = useMountedPages(
    pagerIds,
    askiVisiting && askiComing ? ASKI_TAB_ID : stagedId,
    oneChat ? oneChatVisited : visited,
  );

  // On the index route Aski's chat is on its way: the grid waits for it
  // rather than letting upstream's index start a draft beside it.
  const askiOnTheWay = askiOn && isIndexRoute && askiChat.status === "starting" && tab === null;
  const keepGrid =
    isIndexRoute && (staysOnIndex(workspace, focusedPresence.liveness === "gone") || askiOnTheWay);
  const keeper = (
    <>
      {askiOn ? <AskiKeeper onChat={onAskiChat} /> : null}
      <AskiMomentWatch aski={askiOn && askiChat.status === "ready" ? askiChat.cell : null} />
      <CollectionWatch />
      <AskiSpawn />
      <PlanRunner aski={askiOn && askiChat.status === "ready" ? askiChat.cell : null} />
      <WindowsKeeper onMoved={routeToFocused} onFocusPane={focusPaneAndRoute} />
      <SettledComeBack rowWidth={gridWidth} />
    </>
  );
  if (props.target === null && !keepGrid) {
    return (
      <>
        {keeper}
        {props.fallback}
      </>
    );
  }
  if (!tab && !askiOnTheWay) return keeper;

  // The pane that renders the route as upstream would: the one showing its
  // chat, or the focused pane for a chat just routed to. A route already
  // taken in whose pane has closed is on its way out; no pane renders it.
  const routeHolder = routeCell ? paneShowing(workspace, routeCell) : null;
  const routeIsNew = routeCell !== null && routeKey(routeCell) !== takenRoute;
  const routeOwnerId =
    props.target === null
      ? null
      : oneChatStrip && routeCell !== null
        ? askiShown &&
          panesOf(askiShown).some((pane) => pane.cell && sameChat(pane.cell, routeCell))
          ? (panesOf(askiShown)[0]?.id ?? null)
          : oneChatPaneId(cellPageId(routeCell))
        : (routeHolder?.pane.id ?? (routeIsNew ? focused?.id : null));

  return (
    <SidebarInset
      data-stemcells-workspace=""
      className="h-svh min-h-0 overflow-hidden overscroll-y-none md:h-dvh"
      inert={props.background}
    >
      <ChatsInBackground value={props.background === true}>
        {keeper}
        {/* One chat has no strip: the band stays, the window's title bar, with pop-out and merge controls on desktop. */}
        {oneChat ? (
          <OneChatBand cell={tab && !isAskiTab(tab) ? (focused?.cell ?? null) : null} />
        ) : (
          <TabStrip
            tabs={cellTabs}
            activeTabId={stageId}
            litTabId={litId}
            aski={
              askiOn
                ? {
                    active: askiShown !== null && litId === ASKI_TAB_ID,
                    cell: askiShown ? (panesOf(askiShown)[0]?.cell ?? null) : null,
                    chat: askiChat,
                  }
                : null
            }
            newCell={newCell ? { tab: newCellTab(newCell), taken: newCellIsTaken } : null}
            newTabRef={newTabRef}
            windowTabs={workspace.tabs.length}
            onActivate={activateTabAndRoute}
            onClose={(tabId) => {
              if (readWorkspace().tabs.length > 1) closeTabAndRoute(tabId);
            }}
            onMove={(tabId, toIndex) =>
              // The strip counts the Cells' tabs; Aski's comes before them.
              updateWorkspace((current) =>
                moveTabAfterAski(current, tabId, toIndex + (askiTab ? 1 : 0)),
              )
            }
            onNew={openNewTab}
            onRename={(tabId, name) => updateWorkspace((current) => nameTab(current, tabId, name))}
          />
        )}
        <div data-stemcells-slate="">
          {tab === null ? (
            <div data-stemcells-page="">
              <div data-stemcells-grid="">
                <AskiPane chat={askiChat} target={null} ownsWindowInput={false} focused={false} />
              </div>
            </div>
          ) : (
            <TabPager
              tabIds={pagerIds}
              activeId={pagerActiveId ?? tab.id}
              onTurn={turnToPage}
              newCellId={oneChat ? null : (newCell?.ids.tab ?? null)}
              newTabRef={newTabRef}
              onMotion={newCellMotion}
              shouldCut={() => {
                if (!oneChat || cutPageRef.current === null) return false;
                const cut = cutPageRef.current === activePageId;
                cutPageRef.current = null;
                return cut;
              }}
              onAim={(pageId) => {
                if (oneChat) {
                  if (pageId === activePageId) {
                    setColumnAim(null);
                    return;
                  }
                  const parsed = parseCellPageId(pageId);
                  setColumnAim(parsed?.threadId ?? null);
                  if (parsed !== null) {
                    bringRowIntoView(readColumnLine().stage, parsed.threadId);
                    startOpeningCell(parsed);
                  }
                  return;
                }
                // A turn of the workspace's own aims the strip at the tab already lit.
                setAim(pageId === stageId ? null : { tab: pageId, under: workspace.activeTabId });
              }}
            >
              {mounted.map((tabId) => {
                const pageTab = tabOf(tabId);
                if (!pageTab) return null;
                const onStage = tabId === stagedId;
                return (
                  <PagerPage key={tabId} tabId={tabId} onStage={onStage}>
                    <TabPage
                      tab={oneChat ? focusedAlone(pageTab) : pageTab}
                      onStage={onStage}
                      aski={isAskiTab(pageTab) ? askiChat : null}
                      routeOwnerId={routeOwnerId ?? null}
                      routeTarget={props.target}
                      gridRef={gridRef}
                      onFocus={focusPaneAndRoute}
                      onClose={
                        // Aski's pane never closes, nor the last pane of the last tab, nor One
                        // chat's, which only gives its place to the next chat.
                        oneChat || isAskiTab(pageTab) || holdsOnePane(workspace)
                          ? null
                          : closePaneAndRoute
                      }
                    />
                  </PagerPage>
                );
              })}
            </TabPager>
          )}
          <DropWash />
          <ChatCarry onOpenTab={activateTabAndRoute} />
          {tab !== null && askiSide.on ? (
            <AskiButton side={askiSide} onNewCell={() => openNewPane()} onOpenCell={openBeside} />
          ) : null}
        </div>
      </ChatsInBackground>
    </SidebarInset>
  );
}

/**
 * One tab's page on the slate: its panes, and at its right edge its
 * workbench, which the focused chat's surfaces fill while the page is on
 * stage. Off stage, a page shows its chats as they are but owns no input.
 */
function TabPage(props: {
  tab: Tab;
  onStage: boolean;
  /** Set on Aski's tab: Aski's chat as it stands. */
  aski: AskiChat | null;
  /** The pane the URL names, which renders the route as upstream would. */
  routeOwnerId: string | null;
  routeTarget: ThreadRouteTarget | null;
  /** Set to the grid of the page on stage. */
  gridRef: RefObject<HTMLDivElement | null>;
  onFocus: (paneId: string) => void;
  /** Closes a pane of the tab; null where none may close. */
  onClose: ((paneId: string) => void) | null;
}) {
  const { tab } = props;
  const [workbench, setWorkbench] = useState<HTMLDivElement | null>(null);
  // How many of the page's chats have their panel maximized: one at most,
  // counted so that a hand-over from one chat to another never drops it.
  const [maximized, setMaximized] = useState(0);
  const rowShares = sharesOf(tab.rows);
  const holdsFocus = (column: Column) => column.panes.some((pane) => pane.id === tab.focusedPaneId);
  return (
    <PanelMaximizedContext value={(on) => setMaximized((count) => count + (on ? 1 : -1))}>
      {/* Look: the focused Cell and its workbench take the page (stemcells/workbench). */}
      <Look tab={tab} onStage={props.onStage} workbench={workbench} onFocus={props.onFocus} />
      <EmptyWorkbenchClose tab={tab} onStage={props.onStage} workbench={workbench} />
      {/* Each row, column and pane grows by its share; between each two, a border resizes them.
          Its attributes say what `:has()` would find, which restyled it all (`workspace.css`):
          the row and column holding the focused pane say so, for Look (`look.css`). */}
      <div
        ref={props.onStage ? props.gridRef : undefined}
        data-stemcells-grid=""
        data-many={panesOf(tab).length > 1 ? "" : undefined}
        data-maximized-away={maximized > 0 ? "" : undefined}
      >
        {tab.rows.map((row, rowIndex) => {
          const columnShares = sharesOf(row.columns);
          return (
            <Fragment key={row.id}>
              {rowIndex > 0 ? (
                <Border
                  axis="y"
                  parentId={tab.id}
                  index={rowIndex - 1}
                  shares={rowShares}
                  floors={[rowFloor(tab.rows[rowIndex - 1]!), rowFloor(row)]}
                />
              ) : null}
              <div
                data-stemcells-share=""
                data-holds-focus={row.columns.some(holdsFocus) ? "" : undefined}
                className={cn("flex min-h-0 flex-1", rowIndex > 0 && "border-t")}
                style={{ flexGrow: rowShares[rowIndex] }}
              >
                {row.columns.map((column, columnIndex) => {
                  const paneShares = sharesOf(column.panes);
                  return (
                    <Fragment key={column.id}>
                      {columnIndex > 0 ? (
                        <Border
                          axis="x"
                          parentId={row.id}
                          index={columnIndex - 1}
                          shares={columnShares}
                          floors={[MIN_COLUMN_WIDTH, MIN_COLUMN_WIDTH]}
                        />
                      ) : null}
                      <div
                        data-stemcells-share=""
                        data-holds-focus={holdsFocus(column) ? "" : undefined}
                        className={cn(
                          "flex min-w-0 flex-1 flex-col",
                          columnIndex > 0 && "border-l",
                        )}
                        style={{ flexGrow: columnShares[columnIndex] }}
                      >
                        {column.panes.map((pane, paneIndex) => (
                          <Fragment key={pane.id}>
                            {paneIndex > 0 ? (
                              <Border
                                axis="y"
                                parentId={column.id}
                                index={paneIndex - 1}
                                shares={paneShares}
                                floors={[MIN_PANE_HEIGHT, MIN_PANE_HEIGHT]}
                              />
                            ) : null}
                            <PaneSlot
                              pane={pane}
                              share={paneShares[paneIndex]!}
                              aski={props.aski}
                              stacked={paneIndex > 0}
                              focused={pane.id === tab.focusedPaneId}
                              ownsInput={props.onStage && pane.id === tab.focusedPaneId}
                              routeTarget={
                                pane.id === props.routeOwnerId ? props.routeTarget : null
                              }
                              panelHost={workbench}
                              onFocus={props.onFocus}
                              onClose={props.onClose}
                            />
                          </Fragment>
                        ))}
                      </div>
                    </Fragment>
                  );
                })}
              </div>
            </Fragment>
          );
        })}
      </div>
      {/* The tab's workbench: the focused chat's surfaces (stemcells/upstream/chatPanel). */}
      <div
        ref={setWorkbench}
        data-stemcells-workbench=""
        data-maximized={maximized > 0 ? "" : undefined}
      />
    </PanelMaximizedContext>
  );
}

/**
 * The border before a parent's child at `index + 1`: dragged, it shares out
 * what the two beside it had; double-clicked, it evens out the parent.
 */
function Border(props: {
  axis: Axis;
  /** The tab (for its rows), the row (its columns) or the column (its panes). */
  parentId: string;
  index: number;
  shares: number[];
  floors: [number, number];
}) {
  const { parentId, index } = props;
  return (
    <Separator
      axis={props.axis}
      label={props.axis === "x" ? "Cell width" : "Cell height"}
      shares={[props.shares[index]!, props.shares[index + 1]!]}
      sides={{
        ...growSides(
          props.axis,
          props.floors,
          (lengths) =>
            updateWorkspace((current) =>
              resizePair(current, parentId, index, lengths.before, lengths.after),
            ),
          () => updateWorkspace((current) => evenOut(current, parentId)),
        ),
        // Only a sideways move re-wraps what the Cells show.
        ...(props.axis === "x" ? { still: holdTranscriptsStill } : {}),
      }}
    />
  );
}

/**
 * A pane keeps a chat read to its end at its end as the pane's width
 * changes, and shows the chat's scroll indicator while it scrolls: in
 * Aski's pane too.
 */
function attachPane(pane: HTMLDivElement | null) {
  if (!pane) return undefined;
  const stopKeepingEnd = keepEnd(pane);
  const stopShowingMarks = showMarksWhileScrolling(pane);
  return () => {
    stopKeepingEnd();
    stopShowingMarks();
  };
}

function PaneSlot(props: {
  pane: Pane;
  /** Its share of its column's height. */
  share: number;
  /** Set on Aski's pane: Aski's chat as it stands. */
  aski: AskiChat | null;
  stacked: boolean;
  /** The tab's focused pane. Its composer shows it, never a ring round the pane. */
  focused: boolean;
  /** The focused pane of the page on stage: it owns window input and the workbench. */
  ownsInput: boolean;
  /** Set on the pane the URL names: it renders the route as upstream would. */
  routeTarget: ThreadRouteTarget | null;
  /** The tab's workbench, which the focused pane's surfaces fill. */
  panelHost: HTMLElement | null;
  onFocus: (paneId: string) => void;
  onClose: ((paneId: string) => void) | null;
}) {
  const presence = useCellPresence(props.pane.cell);
  const oneChat = useOneChat();
  const ownsInput = props.ownsInput && !use(ChatsInBackground);
  useLeavesWhenSettled(props.pane, props.onClose !== null && props.aski === null);
  const carried = useCarriedPane() === props.pane.id;
  const ring = useRing(props.pane.cell?.threadId ?? null);
  const { onClose } = props;
  // Other panes render only a chat that still exists, so upstream's view never
  // leaves the route on their behalf (it does for a chat that is gone).
  const target =
    props.routeTarget ??
    (presence.liveness === "alive" && props.pane.cell ? presence.target : null);
  useDetailsClosedAtFirst(target);
  // How many composers are drawn in the pane (`PaneComposerContext`).
  const [composers, setComposers] = useState(0);
  return (
    <div
      ref={attachPane}
      data-stemcells-pane={props.pane.id}
      data-stemcells-share=""
      data-focused={props.focused}
      data-carried={carried || undefined}
      onPointerDownCapture={() => {
        if (!props.focused) props.onFocus(props.pane.id);
      }}
      className={cn("relative flex min-h-0 min-w-0 flex-1 flex-col", props.stacked && "border-t")}
      style={{ flexGrow: props.share }}
    >
      {ring === null ? null : <span key={ring} data-stemcells-arrival="" aria-hidden />}
      {props.aski ? (
        <AskiPane
          chat={props.aski}
          target={target}
          ownsWindowInput={ownsInput}
          focused={props.focused}
        />
      ) : (
        <>
          {/* No header: the line over the composer names the Cell, and the
              pane's buttons float at its top-right (PaneButtons). */}
          <PaneButtons
            cell={props.pane.cell}
            onClose={onClose ? () => onClose(props.pane.id) : null}
          />
          {/* With no composer drawn, no composer's line names the Cell: a pill does. */}
          {props.pane.cell && composers === 0 ? <CellPill cell={props.pane.cell} /> : null}
          {/* A sent chat is carried by its pane's top as by its Cell. */}
          {props.pane.cell?.draftId === null && target ? <PaneGrip cell={props.pane.cell} /> : null}
          {/* Upstream's thread view sizes itself to the window; a pane sizes it to the pane. */}
          <div className="relative flex min-h-0 min-w-0 flex-1 flex-col [&>main]:h-full!">
            {target ? (
              <PaneCellContext value={props.pane.cell}>
                <PaneComposerContext
                  value={(drawn) => setComposers((count) => count + (drawn ? 1 : -1))}
                >
                  <EnvSlotHost>
                    <LineSlotHost slot={ComposerStashSlot}>
                      <ChatPaneView
                        target={target}
                        ownsWindowInput={ownsInput}
                        focused={props.focused}
                        panelHost={props.panelHost}
                      />
                    </LineSlotHost>
                  </EnvSlotHost>
                </PaneComposerContext>
              </PaneCellContext>
            ) : props.pane.cell !== null && presence.liveness === "gone" ? (
              <Empty>
                <EmptyHeader>
                  <EmptyTitle>This Cell is gone</EmptyTitle>
                  <EmptyDescription>
                    {oneChat
                      ? "Its chat was deleted. Pick another Cell in the column."
                      : "Its chat was deleted. ⌘W closes the pane."}
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : null}
          </div>
        </>
      )}
    </div>
  );
}
