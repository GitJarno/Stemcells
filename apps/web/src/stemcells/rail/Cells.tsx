import { useLocation, useNavigate } from "@tanstack/react-router";
import {
  ChevronDownIcon,
  ChevronsLeftIcon,
  Columns2Icon,
  FolderPlusIcon,
  ListIcon,
  PinIcon,
  SearchIcon,
  SettingsIcon,
  SquarePenIcon,
} from "lucide-react";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";

import { ActiveIcon, InputIcon, SettledIcon } from "../brand/StageGlyph";
import { onListOf } from "../needs/CardList";
import { conditionLineOf } from "../needs/conditionLines";
import { inputOf, waitingSince } from "../inbox/loop";
import { inboxOpened, useInbox } from "../inbox/useInbox";
import { useLeaving } from "../needs/leaving";
import { leaving, page, useSettleAtOnce, useWakeByHand } from "../needs/live";
import { useNeeds } from "../needs/stream";
import type { CellStanding, Condition } from "../needs/wire";
import { toneTokenOf } from "../glow/light";
import { resweep, rowCrossing, sweep } from "../motion/beat";
import { drawnMoonPhase } from "../motion/moon";
import { type Sight, watchSight } from "../motion/sight";
import { skyAtStage } from "../motion/sky";
import { ProjectMark } from "../project/ProjectMark";
import { currentActivity } from "../cell/activity";
import { useShownActivity } from "../cell/useShownActivity";
import { CellMark } from "../tabs/CellMark";
import { activityOfStatus } from "../tabs/cellMood";
import { useCellCalls, useCellSubagentsAway } from "../upstream/cellWork";
import { useCellStatus } from "../upstream/status";
import { openNewCellPane } from "../tabs/commands";
import { setPanesOn, useOneChat } from "../tabs/oneChat";
import {
  CellAge,
  CellProjectMark,
  CellProjectMarkOf,
  compactAge,
  useCellLightFacts,
  useCellShell,
  wakeIn,
} from "../upstream/cellRow";
import {
  startOpeningCell,
  useOpenCell,
  useSettledKeptBack,
  useShelves,
  type AsleepCell,
  type ShelvedCell,
} from "../upstream/column";
import { useNowMinuteMs, usePrimaryEnvironmentId } from "../upstream/needs";
import { useRouteNames } from "../upstream/routes";
import { contextMenuSourceOf } from "../upstream/chatHeader";
import {
  isElectron,
  openAddProject,
  openSearch,
  SidebarHostPressureWarning,
  SidebarUpdatePill,
  useRailProjects,
  useShortcutLabel,
  type RailProject,
} from "../upstream/rail";
import { useNavigateToMainApp } from "../upstream/settings";
import {
  cn,
  Menu,
  MenuItem,
  MenuPopup,
  MenuRadioGroup,
  MenuRadioItem,
  MenuTrigger,
  observeResize,
  useSidebar,
} from "../upstream/ui";
import {
  ACTIVITY_WORDS,
  ALL_CHATS,
  EMPTY_WORDS,
  PANES_WORDS,
  PINNED,
  SETTLE,
  STAGE_WORDS,
  WAKE,
  wakesWords,
} from "../../../../../stemcells/words/awake.ts";
import { OPENING_MOTION } from "../../../../../stemcells/brand/opening.ts";
import { clearedWords, STEM_CELL_FACTS } from "../../../../../stemcells/words/inbox.ts";
import { awakeWithPlanned } from "../../../../../stemcells/aski/planned.ts";
import { type Arrival, cellsListed, useArrivals, useArrivalsComing } from "./arrivals";
import { byRecent, type Launchable, rowStateOf, rowStatusOf } from "./awake";
import { COLUMN_STAGES, useColumnStore, type ColumnStage } from "./column";
import { ACT_KEYS, useColumnKeys, useHoverKeys } from "./columnKeys";
import { publishColumnLine, useColumnLit } from "./columnLine";
import { openRowMenu, RowMenu, RowRename, useRowRenaming } from "./rowMenu";
import { stageForm } from "./stageForm";
import { shows } from "./filter";
import { Hops } from "./Hops";
import { standingsOf, type Standings } from "./moves";
import { useLaunchesArrive } from "./launched";
import { litFor } from "./lit";
import { Machines } from "./Machines";
import { useArrivalPlays } from "./Planned";
import { PlanRings } from "./PlanRing";
import { RailButton, UsageButton } from "./RailParts";
import {
  type RowAct,
  RowCell,
  RowEnd,
  RowField,
  type RowLight,
  type RowLook,
  RowMark,
  rowPlateProps,
  RowTitle,
  statusOfLook,
} from "./RowParts";
import { asksByCell } from "./says";
import { ProxyTrack } from "../tabs/ProxyTrack";
import { useRowMotion } from "./rowMotion";
import { ColumnSky } from "./Sky";
import { StagePager } from "./StagePager";
import { useRailUndoNotice } from "./undoNotice";
import { useHoldOpening } from "../opening/handle";
import { reducedMotion } from "../tokens/motion";
import { UndoLine } from "./UndoLine";
import { UnlessBetter, UpdateBanner } from "./UpdateBanner";
import "../tokens/stemcells.css";
import "./rail.css";
import "./cells.css";

const NO_STANDINGS: Standings = new Map();

/** A row's Cell, a sprite pixel to two points: as tall as its two lines. */
const ROW_POINTS = 2;

/** Asleep Cells the list shows before search takes over. */
const ASLEEP_SHOWN = 30;

type Ref = { readonly environmentId: string; readonly threadId: string };

/**
 * The left column as the Cells' line: Input, the Cells that ask, longest waiting first; the
 * Cells awake; those asleep. Each stage is a row at the foot that opens it in its place. It
 * reads the Cells, never the route, so moving between tabs leaves it as it is.
 */
export function Cells() {
  const navigate = useNavigate();
  const lit = useLocation({ select: (location) => litFor(location.pathname) });
  const onSettings = lit === "settings";
  const onUsage = lit === "usage";
  const backToWork = useNavigateToMainApp();
  const searchKeys = useShortcutLabel("commandPalette.toggle");
  const { stage, setStage, setWidth, project: projectKey, setProject } = useColumnStore();
  // The column: the proxy a two-finger swipe scrolls to turn its stages (StagePager.tsx).
  const [proxy, setProxy] = useState<HTMLDivElement | null>(null);
  // The stage a swipe or a click is taking the column to, lit in the rows before it lands.
  const [aim, setAim] = useState<ColumnStage | null>(null);
  const shownStage = aim ?? stage;
  const view = useSyncExternalStore(page.subscribe, page.read, page.read);
  const { cells, conditions } = useNeeds();
  // Awake's rows come with the needs feed, kept from the last load: only a first load waits for
  // the server, and not long.
  useHoldOpening("cells", cells === null, OPENING_MOTION.network);
  const shelves = useShelves();
  const environmentId = usePrimaryEnvironmentId();
  const projects = useRailProjects();
  const now = useNowMinuteMs();
  // A project that's gone shows every one, as no filter does.
  const project = projects.find((each) => each.key === projectKey) ?? null;
  const here = (cell: { readonly projectId: string }) =>
    project === null || (environmentId !== null && shows(project, environmentId, cell.projectId));
  const asleep = shelves.asleep.filter(here);
  // The server sends only its newest settled Cells; Asleep counts the rest it keeps back too.
  const keptBack = useSettledKeptBack((projectId) => here({ projectId }));
  const asleepCount = asleep.length + keptBack;
  const asleepUnlisted = asleepCount - Math.min(asleep.length, ASLEEP_SHOWN);
  // The undo line stands above the stages; with the column hidden, the notice is a toast.
  // Settings and Usage have no ⌘Z to undo with.
  const { open } = useSidebar();
  useRailUndoNotice(!open && lit === null);
  const onList = onListOf(view);
  const sleeping = useLeaving(leaving);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Mark the document root with the Cells column while it is mounted.
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.stemcellsColumn = "cells";
    return () => {
      delete root.dataset.stemcellsColumn;
    };
  }, []);

  const asked = waitingSince(
    onList.map(({ need }) => ({ cell: need.parentThreadId ?? need.threadId, since: need.since })),
  );
  const asks = asksByCell(
    onList.map(({ need }) => need),
    now,
  );
  const ordered = awakeOrder((cells ?? []).filter(here), shelves.pinned, shelves.launches, asked);
  const awake =
    environmentId === null
      ? []
      : ordered.cells.map((cell) =>
          awakeRowOf(cell, environmentId, sleeping.has(cell.threadId), asked, asks),
        );
  // Aski's planned rows (`arrivals.ts`) stand at Awake's top, under the pins, until the machine
  // lists their Cells; then its row takes over where the planned one stands.
  const arrivals = useArrivals();
  // A Cell on its way from Aski shows as its row lands, not before.
  const coming = useArrivalsComing();
  const landed = awake.filter((row) => !coming.has(row.cell.threadId));
  const pins = ordered.cells.slice(0, ordered.pins).filter((cell) => !coming.has(cell.threadId));
  useLaunchesArrive(environmentId);
  const awakeIds = awake.map((row) => row.cell.threadId).join(" ");
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Tell the arrivals' timers which planned Cells the machine lists now.
  useEffect(() => {
    if (arrivals.length > 0 && awakeIds !== "") cellsListed(awakeIds.split(" "));
  }, [awakeIds, arrivals]);
  const awakeShown =
    environmentId === null
      ? []
      : awakeWithPlanned(
          landed,
          (row) => row.cell.threadId,
          pins.length,
          arrivals.filter((arrival) => here(arrival.row)).map((arrival) => arrival.row),
        ).map(({ row, birth }, index): AwakeRow => {
          const arrival = birth && arrivals.find((each) => each.row === birth);
          const shown = row ?? plannedRowOf(birth!, environmentId);
          return {
            ...shown,
            birth: arrival ?? null,
            pinned: index < pins.length,
            leaving: shown.leaving || (row === null && arrival?.state === "gone"),
          };
        });
  const staying = awake.filter((row) => !row.leaving);
  // Input: the same rows, those with an ask open, the longest waiting first. One just
  // answered here has left the asks already (`needs/live.ts`).
  const asking = inputOf(staying, (row) => row.cell.threadId, asked);
  // What the stages list, once read: another project is the list read again (`rowMotion.ts`).
  const rowsView =
    cells === null || environmentId === null ? null : `${environmentId}|${projectKey}`;
  const { loop, fact } = useInbox({
    queue: asking.map((row) => row.cell.threadId),
    view: rowsView,
    stage,
    environmentId,
  });
  const cleared =
    loop.cleared === null
      ? null
      : clearedWords(
          [...loop.cleared.cells].filter((id) => staying.some((row) => row.cell.threadId === id))
            .length,
          loop.cleared.ms,
        );
  // A Cell a shared stop holds reads `working` on the wire and isn't flying.
  const held = staying.filter((row) => row.holds !== null);
  const counts: Record<ColumnStage, number> = {
    needs: asking.length,
    awake: staying.length,
    asleep: asleepCount,
  };
  const openCell = useOpenCell();
  const oneChat = useOneChat();
  useHoverKeys(proxy, lit === null);
  const stageRows: Record<ColumnStage, ReadonlyArray<Ref>> = {
    needs: asking.map((row) => row.cell),
    // A planned row opens once its Cell is listed; one leaving is on its way to sleep.
    awake: awakeShown.filter((row) => row.stage !== null && !row.leaving).map((row) => row.cell),
    asleep: asleep
      .slice(0, ASLEEP_SHOWN)
      .map(({ environmentId, threadId }) => ({ environmentId, threadId })),
  };
  const openStageRows = stageRows[stage];
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Publish the open stage's ordered Cells for One chat's swipe pager.
  useLayoutEffect(() => {
    publishColumnLine(stage, openStageRows);
  }, [stage, openStageRows]);
  useColumnKeys({
    facts: {
      stage,
      rows: stageRows,
    },
    heard: lit === null,
    onTurn: setStage,
    onOpen: (cell) => {
      openCell(cell);
      if (stage === "needs") inboxOpened(cell.threadId);
    },
  });

  return (
    <div ref={setProxy} data-stemcells-cells="" data-stemcells-proxy="">
      <ProxyTrack>
        <ColumnSky at={skyAtStage(shownStage)} moonPhase={drawnMoonPhase(now)} />
        {/* Upstream's sidebar button, or the window's controls, stand here; the capsule at its end. */}
        <div data-stemcells-rail-titlebar="" className={cn(isElectron && "drag-region")}>
          <div
            data-cells-capsule=""
            onWheel={(event) => {
              const target = event.currentTarget;
              if (target.scrollWidth <= target.clientWidth) return;
              if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
              target.scrollLeft += event.deltaY;
            }}
          >
            <Machines on={lit === "disk"} place="head" />
            <PlanRings on={onUsage} place="head" />
          </div>
        </div>
        <div data-cells-top="">
          <button type="button" data-cells-search="" onClick={openSearch}>
            <SearchIcon aria-hidden />
            <span>Search</span>
            {searchKeys ? <kbd>{searchKeys}</kbd> : null}
          </button>
          <RailButton
            label="New Cell"
            detail="⌘T"
            onClick={() => {
              if (!openNewCellPane(project?.scope ?? null)) void navigate({ to: "/" });
            }}
          >
            <SquarePenIcon />
          </RailButton>
        </div>
        {projects.length > 1 || project !== null ? (
          <div data-cells-filter="">
            <ProjectFilter projects={projects} project={project} onPick={setProject} />
          </div>
        ) : null}
        <StagePager
          stage={stage}
          onTurn={setStage}
          onAim={setAim}
          proxy={proxy}
          pages={{
            needs: (
              <AwakeRows
                stage="needs"
                rows={asking}
                now={now}
                view={rowsView}
                shown={stage === "needs"}
                onOpened={inboxOpened}
                empty={<AllClear cleared={cleared} fact={STEM_CELL_FACTS[fact] ?? null} />}
              />
            ),
            awake: (
              <>
                {(conditions ?? []).map((condition) => (
                  <Holding
                    key={condition.key}
                    condition={condition}
                    count={held.filter((row) => row.holds === condition.key).length}
                    now={now}
                  />
                ))}
                <AwakeRows
                  stage="awake"
                  rows={awakeShown}
                  now={now}
                  view={rowsView}
                  shown={stage === "awake"}
                  empty={cells === null ? null : <p data-cells-none="">{EMPTY_WORDS.awake}</p>}
                />
              </>
            ),
            asleep: (
              <Asleep
                view={rowsView}
                shown={stage === "asleep"}
                cells={asleep.slice(0, ASLEEP_SHOWN)}
                now={now}
                more={
                  asleepUnlisted > 0 ? (
                    <button type="button" data-cells-more="" onClick={openSearch}>
                      {asleepUnlisted} more · search finds them
                    </button>
                  ) : null
                }
              />
            ),
          }}
        />
        <nav data-cells-stages="" aria-label="Stages" ref={fitStages}>
          <UndoLine />
          {COLUMN_STAGES.map((each) => (
            <StageRow
              key={each}
              stage={each}
              count={counts[each]}
              held={each === "awake" ? held.length : 0}
              open={shownStage === each}
              onOpen={() => setStage(each)}
            />
          ))}
        </nav>
        <RowMenu />
        <Hops
          standings={cells === null ? NO_STANDINGS : standingsOf(cells, shelves.asleep)}
          environmentId={environmentId}
        />
        {/* T3's memory and overload warning; low disk is the Machines capsule's. */}
        <div data-cells-load="">
          <SidebarHostPressureWarning />
        </div>
        <UpdateBanner />
        <div data-cells-foot="">
          {/* Beside the banner the pill would say the same updates twice. */}
          <UnlessBetter>
            <ul data-stemcells-rail-update="">
              <SidebarUpdatePill />
            </ul>
          </UnlessBetter>
          <RailButton
            label="Settings"
            on={onSettings}
            onClick={() => void (onSettings ? backToWork() : navigate({ to: "/settings" }))}
          >
            <SettingsIcon />
          </RailButton>
          <UsageButton on={onUsage} />
          <span data-cells-foot-gap="" />
          <RailButton
            label={PANES_WORDS.label}
            detail={oneChat ? PANES_WORDS.off : PANES_WORDS.on}
            on={!oneChat}
            onClick={() => setPanesOn(oneChat)}
          >
            <Columns2Icon />
          </RailButton>
          <RailButton label={ALL_CHATS} onClick={() => setWidth("list")}>
            <ListIcon />
          </RailButton>
          <RailButton label="Narrow the column" onClick={() => setWidth("rail")}>
            <ChevronsLeftIcon />
          </RailButton>
        </div>
      </ProxyTrack>
    </div>
  );
}

/**
 * Keeps the open column stage's ordered Cells published when `Cells` isn't mounted (rail or list
 * sidebar modes), so One chat's horizontal swipe and ⌘W settle-next keep working identically.
 */
export function ColumnLineSync() {
  const stage = useColumnStore((store) => store.stage);
  const projectKey = useColumnStore((store) => store.project);
  const view = useSyncExternalStore(page.subscribe, page.read, page.read);
  const { cells } = useNeeds();
  const shelves = useShelves();
  const environmentId = usePrimaryEnvironmentId();
  const projects = useRailProjects();
  const sleeping = useLeaving(leaving);
  const project = projects.find((each) => each.key === projectKey) ?? null;
  const here = (cell: { readonly projectId: string }) =>
    project === null || (environmentId !== null && shows(project, environmentId, cell.projectId));
  const onList = onListOf(view);
  const asked = waitingSince(
    onList.map(({ need }) => ({ cell: need.parentThreadId ?? need.threadId, since: need.since })),
  );
  const ordered = awakeOrder((cells ?? []).filter(here), shelves.pinned, shelves.launches, asked);
  const awake: Ref[] =
    environmentId === null
      ? []
      : ordered.cells
          .filter((cell) => !sleeping.has(cell.threadId))
          .map((cell) => ({ environmentId, threadId: cell.threadId }));
  const rows: ReadonlyArray<Ref> =
    stage === "needs"
      ? inputOf(awake, (row) => row.threadId, asked)
      : stage === "awake"
        ? awake
        : shelves.asleep
            .filter(here)
            .slice(0, ASLEEP_SHOWN)
            .map(({ environmentId: envId, threadId }) => ({ environmentId: envId, threadId }));
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Publish the open stage's ordered Cells while Cells isn't mounted.
  useLayoutEffect(() => {
    publishColumnLine(stage, rows);
  }, [stage, rows]);
  return null;
}

/**
 * Awake's order: pins first, as the person set them, then by the time each row shows, latest
 * first.
 */
function awakeOrder(
  cells: ReadonlyArray<CellStanding>,
  pinned: ReadonlyArray<ShelvedCell>,
  launches: ReadonlyMap<string, Launchable>,
  asked: ReadonlyMap<string, string>,
): { readonly cells: CellStanding[]; readonly pins: number } {
  const pins = new Map(pinned.map((cell, index) => [cell.threadId, index]));
  const first = cells
    .filter((cell) => pins.has(cell.threadId))
    .toSorted((a, b) => pins.get(a.threadId)! - pins.get(b.threadId)!);
  const rest = byRecent(
    cells
      .filter((cell) => !pins.has(cell.threadId))
      .map((cell) => ({
        ...(launches.get(cell.threadId) ?? { createdAt: cell.createdAt, latestRun: null }),
        id: cell.threadId,
        cell,
      })),
    ({ cell }) => sinceOf(cell, asked),
  );
  return { cells: [...first, ...rest.map((each) => each.cell)], pins: first.length };
}

interface AwakeRow {
  readonly cell: Ref;
  readonly title: string;
  readonly line: string | null;
  /** What it asks, in one line, while it asks. */
  readonly ask: string | null;
  /** Null for a planned row the machine doesn't list yet. */
  readonly stage: CellStanding["stage"] | null;
  /** The shared stop that holds it: neither flying nor asking. */
  readonly holds: string | null;
  /** Since when it has been like this: flying, landed, waiting or held. */
  readonly since: string | null;
  /** Going to sleep: it folds away while upstream's settle runs. */
  readonly leaving: boolean;
  /** Its arrival from Aski's plan, while it keeps its place at Awake's top (`arrivals.ts`). */
  readonly birth?: Arrival | null;
  /** One of the person's pins, which stay above what arrives. */
  readonly pinned?: boolean;
}

/** A planned row the machine doesn't list yet, as a row of Awake. */
const plannedRowOf = (
  birth: { readonly threadId: string; readonly title: string },
  environmentId: string,
): AwakeRow => ({
  cell: { environmentId, threadId: birth.threadId },
  title: birth.title,
  line: null,
  ask: null,
  stage: null,
  holds: null,
  since: null,
  leaving: false,
});

const awakeRowOf = (
  cell: CellStanding,
  environmentId: string,
  leaving: boolean,
  asked: ReadonlyMap<string, string>,
  asks: ReadonlyMap<string, string>,
): AwakeRow => ({
  cell: { environmentId, threadId: cell.threadId },
  title: cell.title,
  line: cell.line,
  ask: cell.stage === "needs-you" ? (asks.get(cell.threadId) ?? null) : null,
  stage: cell.stage,
  holds: cell.holds ?? null,
  since: sinceOf(cell, asked),
  leaving,
});

/** The time an awake row shows: since it asked, else since its stage began. */
const sinceOf = (cell: CellStanding, asked: ReadonlyMap<string, string>): string | null =>
  cell.stage === "needs-you" ? (asked.get(cell.threadId) ?? null) : (cell.since ?? null);

/**
 * Which project the column shows, quiet until it's pointed at; every one by default. Adding a
 * project starts here too, as upstream's sidebar's project menu does. It leads the head's row,
 * the capsule (machines, plan) at its end.
 */
function ProjectFilter(props: {
  projects: ReadonlyArray<RailProject>;
  project: RailProject | null;
  onPick: (key: string | null) => void;
}) {
  const { project } = props;
  return (
    <Menu>
      <MenuTrigger render={<button type="button" data-cells-filter-pick="" />}>
        {project ? <ProjectMark project={project.record} size={16} /> : null}
        <span>{project?.name ?? "All projects"}</span>
        <ChevronDownIcon aria-hidden />
      </MenuTrigger>
      <MenuPopup align="start">
        <MenuItem onClick={openAddProject}>
          <FolderPlusIcon />
          Add project
        </MenuItem>
        <MenuRadioGroup
          value={project?.key ?? ALL_PROJECTS}
          onValueChange={(key: string) => props.onPick(key === ALL_PROJECTS ? null : key)}
        >
          <MenuRadioItem value={ALL_PROJECTS} closeOnClick>
            All projects
          </MenuRadioItem>
          {props.projects.map((each) => (
            <MenuRadioItem key={each.key} value={each.key} closeOnClick>
              {each.name}
            </MenuRadioItem>
          ))}
        </MenuRadioGroup>
      </MenuPopup>
    </Menu>
  );
}

const ALL_PROJECTS = "";

/** Each stage's mark: a question mark, a bolt and a completion ring, as the phone's. */
const STAGE_ICONS = {
  needs: InputIcon,
  awake: ActiveIcon,
  asleep: SettledIcon,
} as const;

/**
 * Sets the stages' form (`stageForm.ts`) on their nav as their rows resize, before they paint. A
 * word keeps its room in either form, so the rows measure the same both ways.
 */
function fitStages(nav: HTMLElement | null) {
  if (nav === null) return;
  const labels = [...nav.querySelectorAll("[data-cells-stage-label]")];
  const words = labels.flatMap((label) => label.firstElementChild ?? []);
  return observeResize([...labels, ...words], () => {
    nav.dataset.form = stageForm(
      labels.map((label) => ({
        need: label.firstElementChild?.getBoundingClientRect().width ?? 0,
        room: label.getBoundingClientRect().width,
      })),
    );
  });
}

/**
 * A stage's row at the foot: its icon in the stage's colour, as T3 marks a thread's status, its
 * word and its count; the open one is lit. Settled counts too: how many have landed and been
 * settled. Where a word would truncate, the rows read their icons and counts.
 */
function StageRow(props: {
  stage: ColumnStage;
  count: number;
  /** Cells of this stage a shared stop holds, among its count. */
  held?: number;
  open: boolean;
  onOpen: () => void;
}) {
  const held = props.held ?? 0;
  const Icon = STAGE_ICONS[props.stage];
  return (
    <button
      type="button"
      data-cells-stage={props.stage}
      data-open={props.open ? "true" : "false"}
      data-empty={props.count === 0 ? "true" : "false"}
      aria-pressed={props.open}
      onClick={props.onOpen}
    >
      <span data-cells-stage-mark="" aria-hidden>
        <Icon active={props.open} />
      </span>
      <span data-cells-stage-label="">
        <span>{STAGE_WORDS[props.stage]}</span>
      </span>
      {held > 0 ? <span data-cells-stage-held="">{held} holding</span> : null}
      {/* A hop dives in here (Hops.tsx). */}
      <span data-cells-stage-count="">{props.count}</span>
    </button>
  );
}

/** What one shared stop holds, and until when, over Awake's rows it holds. */
function Holding(props: { condition: Condition; count: number; now: number }) {
  if (props.count === 0) return null;
  const line = conditionLineOf(props.condition, props.now);
  return (
    <div data-cells-head="" data-cells-holding="">
      <span>
        Holding {props.count} · {line.what}
      </span>
      <span>{line.when}</span>
    </div>
  );
}

/**
 * Active's Cells, or Input's, each with Settle, which stops one at work first
 * (`upstream/settle.ts`).
 */
function AwakeRows(props: {
  stage: "needs" | "awake";
  rows: ReadonlyArray<AwakeRow>;
  now: number;
  view: string | null;
  shown: boolean;
  empty: ReactNode;
  /** A row's chat opened by the person. */
  onOpened?: (threadId: string) => void;
}) {
  const sleep = useSettleAtOnce();
  const list = useRowMotion(
    props.rows.map((row) => row.cell.threadId),
    props.view,
    props.shown,
  );
  // Where a planned row lands (`arrivals.ts`), whether the list is empty or not.
  const arrive = props.stage === "awake" ? "awake" : undefined;
  if (props.rows.length === 0) return <div data-cells-arrive={arrive}>{props.empty}</div>;
  return (
    <ol
      ref={list}
      data-cells-rows=""
      data-cells-arrive={arrive}
      aria-label={STAGE_WORDS[props.stage]}
    >
      {props.rows.map((row) => (
        <AwakeCell
          key={row.cell.threadId}
          row={row}
          now={props.now}
          onSleep={() => void sleep(row.cell)}
          onOpened={props.onOpened}
        />
      ))}
    </ol>
  );
}

/**
 * Input with nothing asking: once a clearing ends, what it did and a fact about stem cells,
 * until the person turns away; else that nothing needs them.
 */
function AllClear(props: { cleared: string | null; fact: string | null }) {
  if (props.cleared === null) return <p data-cells-none="">{EMPTY_WORDS.needs}</p>;
  return (
    <div data-cells-none="" data-cells-cleared="">
      <p>{props.cleared}</p>
      {props.fact === null ? null : <p data-cells-fact="">{props.fact}</p>}
    </div>
  );
}

/** Every settled Cell, the latest first, each with Wake. */
function Asleep(props: {
  cells: ReadonlyArray<AsleepCell>;
  now: number;
  more: ReactNode;
  view: string | null;
  shown: boolean;
}) {
  const list = useRowMotion(
    props.cells.map((cell) => cell.threadId),
    props.view,
    props.shown,
  );
  if (props.cells.length === 0 && props.more === null) {
    return <p data-cells-none="">{EMPTY_WORDS.asleep}</p>;
  }
  return (
    <ol ref={list} data-cells-rows="" aria-label={STAGE_WORDS.asleep}>
      {props.cells.map((cell) => (
        <AsleepCellRow key={cell.threadId} cell={cell} now={props.now} />
      ))}
      {props.more ? <li>{props.more}</li> : null}
    </ol>
  );
}

/**
 * An awake Cell on two lines: its project's mark, its title and where it stands; then its own
 * words and how long it has been like this. Settle takes the time's place.
 */
function AwakeCell(props: {
  row: AwakeRow;
  now: number;
  onSleep: () => void;
  onOpened: ((threadId: string) => void) | undefined;
}) {
  const { row } = props;
  const ref = { ...row.cell, draftId: null };
  const shell = useCellShell(ref);
  const { driver, unseen } = useCellLightFacts(ref);
  const state = rowStateOf(row.holds === null ? (row.stage ?? undefined) : undefined, unseen);
  const status = rowStatusOf(state, shell?.hasPendingApprovals === true);
  const look: RowLook =
    row.stage === null ? "starting" : row.holds !== null ? "holding" : (status ?? "seen");
  const words =
    look === "working" ? (
      <FlyingWords cell={ref} />
    ) : look === "input" || look === "approval" ? (
      row.ask
    ) : look === "done" || look === "seen" ? (
      row.line
    ) : null;
  return (
    <CellLine
      cell={row.cell}
      title={row.title}
      look={look}
      words={words}
      leaving={row.leaving}
      light={{ state, tone: toneTokenOf(driver) }}
      when={row.since === null ? null : compactAge(row.since, props.now)}
      act={
        row.stage === null
          ? null
          : {
              label: SETTLE,
              icon: <SettledIcon aria-hidden />,
              run: props.onSleep,
              key: ACT_KEYS.settle,
            }
      }
      onOpened={props.onOpened}
      birth={row.birth ?? null}
      pinned={row.pinned === true}
    />
  );
}

/** What a flying Cell is doing, as its creature acts it out (`tabs/CellMark.tsx`). */
function FlyingWords(props: { cell: { environmentId: string; threadId: string; draftId: null } }) {
  const status = useCellStatus(props.cell);
  const working = status === "Working";
  const calls = useCellCalls(props.cell, working);
  const away = useCellSubagentsAway(props.cell);
  const shown = useShownActivity(currentActivity(working, calls));
  const activity = shown ?? activityOfStatus(status, away);
  return activity === undefined ? null : ACTIVITY_WORDS[activity];
}

function AsleepCellRow(props: { cell: AsleepCell; now: number }) {
  const { cell } = props;
  const wake = useWakeByHand();
  // Off the list at once while the wake runs; back if it fails.
  const [waking, setWaking] = useState(false);
  const ref = { environmentId: cell.environmentId, threadId: cell.threadId };
  return (
    <CellLine
      cell={ref}
      title={cell.title}
      look="asleep"
      words={cell.wakesAt === null ? null : wakesWords(`in ${wakeIn(cell.wakesAt, props.now)}`)}
      leaving={waking}
      light={null}
      when={compactAge(cell.since, props.now)}
      act={{
        label: WAKE,
        icon: <ActiveIcon aria-hidden />,
        key: ACT_KEYS.wake,
        run: () => {
          setWaking(true);
          void wake(ref, cell.wakesAt !== null).then((woke) => {
            if (!woke) setWaking(false);
          });
        },
      }}
    />
  );
}

/**
 * One Cell's row on two lines that never leave it: its mark, title and status icon over its own
 * words and time, in the status's colour. Settle or Wake takes the time's place while pointed at;
 * leaving, it folds away. Its pieces are the rows' own (`RowParts.tsx`), as the plan's rows are.
 */
function CellLine(props: {
  cell: Ref;
  title: string;
  /** Where it stands: the icon at its first line's end, and its time's colour. */
  look: RowLook;
  /** Its own words on its second line: what it asks, is doing, or how it landed. */
  words: ReactNode;
  leaving: boolean;
  light: RowLight | null;
  /** How long it has been like this; upstream's age while the stream doesn't say. */
  when: string | null;
  /** None for a planned row whose Cell hasn't started. */
  act: RowAct | null;
  onOpened?: ((threadId: string) => void) | undefined;
  /** Its arrival from Aski's plan: its Cell forms as it lands (`Planned.tsx`). */
  birth?: Arrival | null;
  pinned?: boolean;
}) {
  const open = useOpenCell();
  const ref = { ...props.cell, draftId: null };
  const shell = useCellShell(ref);
  // The chat in front: its row is lit, as the one the keys step from, or the swipe's target.
  const routeNames = useRouteNames(props.cell.threadId);
  const current = useColumnLit(props.cell.threadId, routeNames);
  const renaming = useRowRenaming(props.cell.threadId);
  const birth = props.birth ?? null;
  const born = birth?.row ?? null;
  const row = useRef<HTMLLIElement>(null);
  useArrivalPlays(row, birth);
  const onOpen = () => {
    // A planned Cell opens once its chat is known here.
    if (shell === null && born !== null) return;
    open(props.cell);
    props.onOpened?.(props.cell.threadId);
  };
  const onIntent = () => {
    if (shell === null && born !== null) return;
    startOpeningCell(props.cell);
  };
  const { light } = props;
  return (
    <li
      ref={row}
      data-cells-row=""
      data-cells-thread={props.cell.threadId}
      data-leaving={props.leaving ? "" : undefined}
      data-pinned={props.pinned ? "" : undefined}
      data-born={born === null ? undefined : ""}
      inert={props.leaving}
    >
      <div data-cells-row-fold="">
        <div
          {...rowPlateProps({
            light,
            onOpen,
            onIntent,
            current,
            onMenu: (event) => {
              event.preventDefault();
              openRowMenu({
                cell: props.cell,
                x: event.clientX,
                y: event.clientY,
                source: contextMenuSourceOf(event),
              });
            },
          })}
          data-cells-lines=""
        >
          {light === null ? null : (
            <RowField>
              <RowBand on={light.state === "flying"} />
            </RowField>
          )}
          <RowCell>
            <CellMark cell={ref} points={ROW_POINTS} forms={born !== null} driver={born?.driver} />
          </RowCell>
          <span data-cells-row-lines="">
            <span data-cells-row-head="">
              {shell !== null ? (
                <CellProjectMark shell={shell} />
              ) : born !== null ? (
                <CellProjectMarkOf
                  environmentId={props.cell.environmentId}
                  projectId={born.projectId}
                />
              ) : null}
              {renaming ? <RowRename cell={props.cell} /> : <RowTitle>{props.title}</RowTitle>}
              {props.pinned ? (
                <span data-cells-row-pin="" role="img" aria-label={PINNED}>
                  <PinIcon aria-hidden />
                </span>
              ) : null}
              <RowMark look={props.look} />
            </span>
            <span data-cells-row-says="" data-look={props.look}>
              <span data-cells-row-words="">{props.words}</span>
              <RowEnd
                lit={false}
                status={statusOfLook(props.look)}
                when={
                  props.when ??
                  (shell === null ? null : <CellAge shell={shell} settled={light === null} />)
                }
                act={props.act}
              />
            </span>
          </span>
        </div>
      </div>
    </li>
  );
}

/** The band's width, a little wider than a word's sheen: a row is wider than a word. */
const BAND_WIDTH = 48;
/** The composer's lean (`glow/light.ts`): a shear, its top ahead. */
const BAND_LEAN = "skewX(-24deg)";

/**
 * The flying Cell's band, crossing its own row on the composer's beat (`motion/beat.ts`), as the
 * phone's rows cross theirs: slowly, so a list of flying Cells reads as work going on rather
 * than flashes. Only a transform moves; it holds unseen, steps beside another app and stays
 * still with less motion. A landing lets the pass under way finish, and the field fades.
 */
function RowBand(props: { on: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  const { on } = props;

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Own the band's crossing and its size, motion and sight watchers while the Cell flies.
  useLayoutEffect(() => {
    const band = ref.current;
    const plate = band?.closest("[data-cells-open]");
    const column = band?.closest("[data-stemcells-cells]");
    if (!on || !band || !plate || !column) return;
    let crossingNow: Animation | null = null;
    let sight: Sight = "focused";
    const aim = () => {
      if (reducedMotion() || sight === "hidden") {
        crossingNow?.cancel();
        crossingNow = null;
        return;
      }
      const { from, to } = rowCrossing(plate.getBoundingClientRect().width, BAND_WIDTH);
      const stepped = sight === "unfocused";
      if (crossingNow) resweep(crossingNow, from, to, BAND_LEAN, stepped);
      else crossingNow = sweep(band, from, to, BAND_LEAN, stepped);
    };
    aim();
    // oxlint-disable-next-line t3code/no-raw-resize-observer -- The place goes to the band's animation, never into React state.
    const sized = new ResizeObserver(aim);
    sized.observe(column);
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    motion.addEventListener("change", aim);
    // The plate, which holds still: the band itself rests off it.
    const unwatch = watchSight(plate, (now) => {
      sight = now;
      aim();
    });
    return () => {
      sized.disconnect();
      motion.removeEventListener("change", aim);
      unwatch();
      const pass = crossingNow?.effect?.getComputedTiming().currentIteration;
      if (typeof pass === "number") crossingNow?.effect?.updateTiming({ iterations: pass + 1 });
      else crossingNow?.cancel();
    };
  }, [on]);

  return <span ref={ref} data-cells-band="" style={{ width: BAND_WIDTH }} />;
}
