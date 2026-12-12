// Replaces `features/home/HomeScreen.tsx` (`substitutes.cjs`): the Cells' line under Aski, T3's
// list handed each segment's Cells, a list per segment. In the iOS workspace our picks narrow it
// (`home/scope.tsx`) and T3's own pick stays unset. Where it has no header (Android, outside the
// workspace) and searching, T3's, its hits ending above the Duo's search field.
import { Atom } from "effect/reactivity";
import { type ReactNode, useMemo } from "react";
import { Platform } from "react-native";

import * as Upstream from "../../../features/home/HomeScreen";
import { allAskiChatIds, useServerAski } from "../../aski/chat";
import { useScratchProjectKeys } from "../../aski/useAskiChat";
import { HomeFront } from "../../home/HomeFront";
import { inEffect, NO_PICKS, type Picks } from "../../home/picks";
import { useMinute } from "../../home/state";
import { usePicks } from "../../home/usePicks";
import { LineHome } from "../../line/LineHome";
import { OPENING_MOTION } from "../../../../../../stemcells/brand/opening.ts";
import { firstLaunchWaits } from "../../opening/firstLaunch";
import { useHoldOpening } from "../../opening/useHoldOpening";
import { answeredAll } from "../../line/read";
import { useKeepReading, useReadings } from "../../line/readings";
import {
  type OlderSettledScope,
  useOlderSettledShelf,
  useWorkspaceTabControls,
  WorkspaceTabsContext,
  type WorkspaceTabsState,
} from "../home";
import { useOverSearch } from "../overSearch";
import { buildHomeProjectScopes } from "../threads";

export * from "../../../features/home/HomeScreen";

type Props = Parameters<typeof Upstream.HomeScreen>[0];
type Place = { readonly environmentId: string; readonly projectId: string };

export function HomeScreen(props: Props) {
  const workspace = useWorkspaceTabControls();
  // T3's own word for its list on screen: a sidebar beside a chat counts (`useHomeRouteVisible`).
  const inFront = props.visible;
  const now = useMinute();
  const readings = useReadings();
  const reports = useServerAski();
  const scratch = useScratchProjectKeys();
  const picked = usePicks();
  const ours = Platform.OS === "ios" && workspace !== null;
  const scope = scopeOf(ours ? picked : NO_PICKS, props);
  // The settled chats each server keeps back from the phone, counted with those it holds.
  const older = useOlderSettledShelf({
    scopes: scope.olderScopes,
    expanded: false,
    visibleCount: 0,
  });
  const olderSettled = older.unloadedCount(
    props.threads.filter((thread) => thread.archivedAt === null && scope.inView(thread)),
  );
  const { catalogState } = props;
  const ready = catalogState.hasLoadedShellSnapshot && props.projects.length > 0;
  // A saved machine on its way: the home stands as it will, so nothing swaps in under it.
  const connecting =
    catalogState.hasConnectingEnvironment &&
    !catalogState.hasLoadedShellSnapshot &&
    catalogState.connectionError === null;
  const searching = props.searchQuery.trim() !== "";
  const tabbed = ours && (ready || connecting);
  useKeepReading(props.threads, now, inFront && tabbed);
  // The first screen is the Cells as last kept, never the network's: the live list comes in place
  // after it. Only a launch with nothing kept waits for a machine, and the opening's cap bounds it.
  useHoldOpening("shells", firstLaunchWaits(catalogState), OPENING_MOTION.network);
  // T3's own pick narrows nothing where ours do, or a pick made before ours hides Cells unseen.
  const upstream = ours
    ? { ...props, selectedEnvironmentId: null, selectedProjectKey: null }
    : props;
  if (!tabbed) {
    const list = (
      <Upstream.HomeScreen
        {...upstream}
        threads={ours ? props.threads.filter((thread) => scope.inView(thread)) : props.threads}
      />
    );
    return (
      <HomeFront inFront={inFront}>{ours ? <AboveSearch>{list}</AboveSearch> : list}</HomeFront>
    );
  }

  const aski = allAskiChatIds(props.threads, scratch, reports);
  const cells = props.threads.filter(
    (thread) =>
      thread.archivedAt === null &&
      thread.lineage.relationshipToParent !== "subagent" &&
      !aski.has(thread.id),
  );
  const list = (threads: Props["threads"], pending: boolean) => (
    <FromTheTop>
      <Upstream.HomeScreen
        {...upstream}
        searchQuery=""
        threads={threads}
        pendingTasks={pending ? props.pendingTasks : []}
      />
    </FromTheTop>
  );
  const searchOverlay = searching ? (
    <AboveSearch>
      <Upstream.HomeScreen
        {...upstream}
        threads={props.threads.filter((thread) => scope.inView(thread))}
      />
    </AboveSearch>
  ) : null;

  return (
    <HomeFront inFront={inFront}>
      <LineHome
        cells={cells}
        readings={readings}
        known={answeredAll(readings, scope.machines)}
        connecting={!ready}
        now={now}
        inView={scope.inView}
        picks={scope.picks}
        environmentId={scope.machine}
        pending={props.pendingTasks.length}
        olderSettled={olderSettled}
        renderList={list}
        search={searchOverlay}
      />
    </HomeFront>
  );
}

/**
 * T3's list ends `bottomClearance` from the foot, which on the Duo leaves out the search field
 * once it rides a keyboard: the last hits stood under it. The foot knows where the field stands
 * (`homeFoot.ts`, `hits`).
 */
function AboveSearch(props: { readonly children: ReactNode }) {
  const workspace = useWorkspaceTabControls();
  const { hits } = useOverSearch();
  const value =
    workspace === null
      ? null
      : { ...workspace, bottomClearance: Math.max(workspace.bottomClearance, hits) };
  return <WorkspaceTabsContext value={value}>{props.children}</WorkspaceTabsContext>;
}

/**
 * T3's list keeps one scroll offset for the workspace's Threads tab and puts it back each time
 * it mounts, so a segment opened where another was scrolled, Aski under the header. In the home
 * each segment opens at its top; the offset still follows the list for T3's search.
 */
function FromTheTop(props: { readonly children: ReactNode }) {
  const workspace = useWorkspaceTabControls();
  const base = workspace?.stateAtom;
  const stateAtom = useMemo(() => (base === undefined ? undefined : threadsAtTop(base)), [base]);
  if (workspace === null || stateAtom === undefined) return props.children;
  return (
    <WorkspaceTabsContext
      value={{
        ...workspace,
        getScrollOffset: (tab) => (tab === "threads" ? 0 : workspace.getScrollOffset(tab)),
        stateAtom,
      }}
    >
      {props.children}
    </WorkspaceTabsContext>
  );
}

/** The workspace's tab state with its Threads tab scrolled to the top. */
const threadsAtTop = (base: Atom.Atom<WorkspaceTabsState>) =>
  Atom.make((get) => {
    const state = get(base);
    const threads = { ...state.tabs.threads, scrollOffset: 0 };
    return { ...state, tabs: { ...state.tabs, threads } };
  });

/** What the picks narrow the home to, from the machines and projects that still exist. */
function scopeOf(picks: Picks, props: Props) {
  const allMachines = props.environments.map((environment) => String(environment.environmentId));
  const pickedMachines = inEffect(picks.machines, allMachines);
  const everywhere = buildHomeProjectScopes({
    projects: props.projects,
    environmentId: null,
    projectGroupingMode: props.projectGroupingMode,
  });
  // As the header lists them: the projects on the machines picked; one on none narrows nothing.
  const listed = everywhere.filter(
    (project) =>
      pickedMachines.length === 0 ||
      project.projectRefs.some((ref) => pickedMachines.includes(String(ref.environmentId))),
  );
  const pickedProjects = inEffect(
    picks.projects,
    listed.map((project) => project.key),
  );
  const chosen = listed.filter((project) => pickedProjects.includes(project.key));
  const projectKeys = new Set(
    chosen.flatMap((project) =>
      project.projectRefs.map((ref) => `${ref.environmentId}:${ref.projectId}`),
    ),
  );
  const olderScopes = props.environments.flatMap(({ environmentId }): OlderSettledScope[] => {
    if (pickedMachines.length > 0 && !pickedMachines.includes(String(environmentId))) return [];
    if (chosen.length === 0) return [{ environmentId, projectIds: null }];
    const projectIds = chosen.flatMap((project) =>
      project.projectRefs.flatMap((ref) =>
        ref.environmentId === environmentId ? [ref.projectId] : [],
      ),
    );
    return projectIds.length === 0 ? [] : [{ environmentId, projectIds }];
  });
  return {
    /** Where the servers' older settled chats are counted: the machines and projects in view. */
    olderScopes,
    machines: pickedMachines.length > 0 ? pickedMachines : allMachines,
    /** The one machine picked, whose Aski the header opens. */
    machine: pickedMachines.length === 1 ? (pickedMachines[0] ?? null) : null,
    picks: `${pickedMachines.join(" ")}|${[...projectKeys].sort().join(" ")}`,
    inView: (place: Place) =>
      (pickedMachines.length === 0 || pickedMachines.includes(String(place.environmentId))) &&
      (projectKeys.size === 0 || projectKeys.has(`${place.environmentId}:${place.projectId}`)),
  };
}
