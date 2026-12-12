import "../upstream/appStyles";
import "../tokens/stemcells.css";

import type { ReactElement, ReactNode } from "react";
import { describe, expect, it, vi } from "vite-plus/test";
import { cdp, page, userEvent } from "vite-plus/test/browser";

import {
  clearPlannedRows,
  type PlannedRow,
  setPlannedRows,
} from "../../../../../stemcells/aski/planned.ts";
import { APP_NAME } from "../brand/name";
import { needFixture, NOW, requestFixture } from "../needs/fixtures";
import type { CellStanding, Condition, Need } from "../needs/wire";
import { REST_SLOT, SLOTS } from "../tabs/proxy";
import { act, render } from "../upstream/testRender";
import type { DesktopUpdateState } from "../upstream/updates";
import { useProviderRun, type ProviderOffer } from "../updates/providers";
import { useUpdateWanted } from "../updates/wanted";
import { Cells } from "./Cells";
import { useColumnStore } from "./column";
import { UpdateDriver } from "./UpdateBanner";

const spies = vi.hoisted(() => ({
  menu: vi.fn(),
  rename: vi.fn((_title: string): string | undefined => undefined),
  settle: vi.fn(),
  wake: vi.fn(),
  open: vi.fn(),
  download: vi.fn(async () => true),
  install: vi.fn(async () => true),
  openLink: vi.fn(),
  newCellPane: vi.fn(() => true),
  updateProviders: vi.fn(async () => [{ key: "mac:codex", failure: null }]),
}));
/** Tells the column the stream changed, as the live stream does. */
const changes = vi.hoisted(() => {
  const listeners = new Set<() => void>();
  let version = 0;
  return {
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    read: () => version,
    tell: () => {
      version += 1;
      for (const listener of listeners) listener();
    },
  };
});
/** The thread the route names: the chat in front. */
const route = vi.hoisted(() => ({ thread: null as string | null }));
/** The app's update as the desktop reports it; each test sets it in `setup`. */
const desktop = vi.hoisted(() => ({
  update: null as DesktopUpdateState | null,
  providers: [] as ReadonlyArray<ProviderOffer>,
}));

const needs: Need[] = [
  needFixture({
    key: "thread-a:request:1",
    threadId: "thread-a",
    title: "Move the images to WebP",
    kind: "question",
    request: requestFixture({
      id: "1",
      kind: "user_input",
      prompt: null,
      questions: [
        {
          id: "q",
          header: "Originals",
          question: "Delete the 214 original PNGs once the WebP copies are in?",
          options: [
            { label: "Keep them", description: "Nothing is lost.", value: null },
            { label: "Delete them", description: "The repo shrinks by 40 MB.", value: null },
          ],
          multiSelect: false,
          allowCustomAnswer: true,
        },
      ],
    }),
  }),
  needFixture({
    key: "thread-b:request:2",
    number: 2,
    threadId: "thread-b",
    title: "Hero images",
    kind: "question",
    request: requestFixture({
      id: "2",
      kind: "user_input",
      prompt: null,
      questions: [
        {
          id: "q",
          header: "Format",
          question: "Which format for the hero images?",
          options: [
            { label: "WebP", description: "Every browser shows it.", value: null },
            { label: "AVIF", description: "A third smaller.", value: null },
          ],
          multiSelect: false,
          allowCustomAnswer: true,
        },
      ],
    }),
  }),
];

const standing = (threadId: string, stage: CellStanding["stage"], line: string): CellStanding => ({
  threadId,
  projectId: "project-shop",
  title:
    threadId === "thread-b"
      ? "Chat thread-b, choosing one format for every hero image on the site"
      : `Chat ${threadId}`,
  stage,
  line,
  createdAt: "2026-10-26T10:00:00.000Z",
});

const cells: CellStanding[] = [
  standing("thread-a", "needs-you", ""),
  standing("thread-b", "needs-you", ""),
  standing("thread-w", "working", "Running benchmarks, 3 of 5"),
  standing("thread-l1", "done", "Done: #312 merged"),
  standing("thread-l2", "done", "Done: #309 merged"),
];

/** When the person last brought each Cell forward: Awake's order where a row shows no time. */
const launches = new Map(
  (
    [
      ["thread-a", "10:00"],
      ["thread-b", "10:01"],
      ["thread-w", "10:05"],
      ["thread-l1", "10:02"],
      ["thread-l2", "10:08"],
    ] as const
  ).map(([id, at]) => [id, { id, createdAt: `2026-10-26T${at}:00.000Z`, latestRun: null }]),
);

let stream:
  | { needs: Need[]; cells: CellStanding[]; conditions?: Condition[]; live: boolean }
  | undefined;
/** The stream's one list, made on first read: the mock's factory runs before this file's constants. */
function streamState() {
  stream ??= { needs, cells, live: true };
  return stream;
}

vi.mock("../needs/stream", async (importOriginal) => {
  const { useSyncExternalStore } = await import("react");
  return {
    ...(await importOriginal<typeof import("../needs/stream")>()),
    readNeeds: () => streamState(),
    subscribeNeeds: () => () => undefined,
    useNeeds: () => {
      useSyncExternalStore(changes.subscribe, changes.read);
      return streamState();
    },
  };
});

vi.mock("../upstream/needs", () => ({
  COMPOSER_SURFACE_SELECTOR: '[data-chat-composer-surface="true"]',
  usePrimaryEnvironmentId: () => "env",
  useNowMinuteMs: () => NOW,
  useDraftText: () => "",
  observeResize: () => () => undefined,
  openPrimaryStream: () => new Promise(() => undefined),
  sendThreadCommand: async () => ({ ok: true }),
  unsnoozeCell: async () => ({ ok: true }),
  ChatMarkdown: (props: { text: string }) => props.text,
  cellRef: () => null,
  useRepositoryUrl: () => null,
}));

vi.mock("../upstream/column", () => ({
  useShelves: () => ({
    asleep: [
      {
        environmentId: "env",
        threadId: "thread-z",
        projectId: "project-shop",
        title: "Nightly report",
        since: "2026-10-26T09:00:00.000Z",
        wakesAt: "2026-10-26T15:00:00.000Z",
      },
      {
        environmentId: "env",
        threadId: "thread-s",
        projectId: "project-shop",
        title: "Bump dependencies",
        since: "2026-10-25T09:00:00.000Z",
        wakesAt: null,
      },
    ],
    pinned: [
      { environmentId: "env", threadId: "thread-l1", projectId: "project-shop", title: "Chat l1" },
      { environmentId: "env", threadId: "thread-p", projectId: "project-harbor", title: "Roadmap" },
    ],
    launches,
  }),
  // Harbor's older settled Cells, which the server keeps back.
  useSettledKeptBack: (shown: (projectId: string) => boolean) => (shown("project-harbor") ? 40 : 0),
  startOpeningCell: () => {},
  useOpenCell: () => spies.open,
}));

vi.mock("../upstream/routes", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../upstream/routes")>()),
  useRouteNames: (threadId: string) => route.thread === threadId,
  useRouteThreadReader: () => () => route.thread,
}));
// Upstream's thread menu, as the row opens it: the menu's own items are upstream's.
vi.mock("../upstream/chatHeader", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../upstream/chatHeader")>()),
  useCellMenuAt:
    (cell: { threadId: string } | null, onStartRename: () => void) =>
    (position: { x: number; y: number }) =>
      spies.menu(cell?.threadId, position, onStartRename),
  useCellRenaming: () => ({ title: "Chat thread-l1", commitRename: spies.rename }),
}));
vi.mock("../upstream/settle", () => ({
  useSettleCell: () => spies.settle,
  useWakeCell: () => spies.wake,
}));
vi.mock("../upstream/thread", () => ({
  useCellPlace: () => ({ name: "shop", isProject: true }),
  useCellTitle: () => null,
}));
vi.mock("../tabs/CellMark", () => ({ CellMark: () => <span data-testid="sprite" /> }));
// A flying row says what its Cell does: here the model thinks, with no call in flight.
vi.mock("../upstream/status", () => ({
  useCellStatus: (cell: { threadId: string } | null) =>
    cell?.threadId === "thread-w" ? "Working" : "Ready",
}));
vi.mock("../upstream/cellWork", () => ({
  useCellCalls: () => [],
  useCellSubagentsAway: () => 0,
}));
// A row's parts read upstream's thread store; here each says a fixed age and project, and the
// Cells are Claude's, the last to land not yet opened.
vi.mock("../upstream/cellRow", () => ({
  useCellShell: (cell: { threadId: string }) => ({ id: cell.threadId }),
  useCellLightFacts: (cell: { threadId: string }) => ({
    driver: "claudeAgent",
    unseen: cell.threadId === "thread-l2",
  }),
  CellAge: () => "5m",
  compactAge: () => "12m",
  wakeIn: () => "3h",
  CellProjectMark: () => <span data-cells-row-project="">shop</span>,
  CellProjectMarkOf: () => <span data-cells-row-project="">shop</span>,
}));
vi.mock("../project/ProjectMark", () => ({ ProjectMark: () => null }));
vi.mock("../upstream/rail", () => ({
  // The desktop app, whose column also turns its stages by key.
  isElectron: true,
  openSearch: () => undefined,
  openAddProject: () => undefined,
  SidebarHostPressureWarning: () => <div data-testid="upstream-load-warning" />,
  SidebarUpdatePill: () => <li data-testid="upstream-update-pill" />,
  useShortcutLabel: () => "⌘K",
  useUsageEntryShown: () => true,
  useRailProjects: () => [
    {
      key: "harbor",
      name: "Harbor",
      record: {},
      memberKeys: ["env:project-harbor"],
      scope: { id: "project-harbor" },
    },
    {
      key: "shop",
      name: "Shop",
      record: {},
      memberKeys: ["env:project-shop"],
      scope: { id: "project-shop" },
    },
  ],
}));
vi.mock("../tabs/commands", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../tabs/commands")>()),
  openNewCellPane: spies.newCellPane,
}));
vi.mock("../upstream/settings", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../upstream/settings")>()),
  useNavigateToMainApp: () => async () => undefined,
}));
vi.mock("../upstream/ui", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../upstream/ui")>()),
  useSidebar: () => ({ open: true, isMobile: false }),
  Tooltip: (props: { children: ReactNode }) => props.children,
  TooltipTrigger: (props: { render: ReactElement }) => props.render,
  TooltipPopup: () => null,
}));
vi.mock("../upstream/updates", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../upstream/updates")>()),
  useDesktopUpdateState: () => desktop.update,
  useProviderOffers: () => desktop.providers,
  useUpdateProviders: () => spies.updateProviders,
  useCellsResumeAfterRestart: () => true,
  downloadUpdate: spies.download,
  installUpdate: spies.install,
  openLink: spies.openLink,
  pullRequestUrl: (number: number) => `https://github.com/example/stemcells/pull/${number}`,
}));
vi.mock("./PlanRing", () => ({ PlanRing: () => null, PlanRings: () => null }));
vi.mock("./Machines", () => ({ Machines: () => null }));
vi.mock("./undoNotice", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./undoNotice")>()),
  useRailUndoNotice: () => undefined,
}));

const upToDate: DesktopUpdateState = {
  enabled: true,
  status: "up-to-date",
  channel: "nightly",
  currentVersion: "0.1.1-nightly.20261024.7266",
  hostArch: "arm64",
  appArch: "arm64",
  runningUnderArm64Translation: false,
  availableVersion: null,
  downloadedVersion: null,
  releaseNotes: [],
  omittedReleaseCount: 0,
  downloadPercent: null,
  checkedAt: "2026-10-26T10:00:00.000Z",
  message: null,
  errorContext: null,
  canRetry: false,
};

/** Two days of merges to main: five pull requests, three of them listed. */
const available: DesktopUpdateState = {
  ...upToDate,
  status: "available",
  availableVersion: "0.1.1-nightly.20261026.7271",
  releaseNotes: [
    {
      version: "0.1.1-nightly.20261026.7271",
      items: [
        "The phone's + opens Add to Chat (#300)",
        "The left column is the Cells' line (#302)",
      ],
      totalItems: 2,
    },
    {
      version: "0.1.1-nightly.20261025.7269",
      items: ["Aski stands in the phone's new chat (#299)"],
      totalItems: 3,
    },
  ],
};

/** A row of Aski's plan, as the plan tray sets it. */
const planned = (threadId: string): PlannedRow => ({
  threadId,
  projectId: "project-shop",
  title: "Rework the film page",
  born: NOW,
});

function setup(update: DesktopUpdateState | null, providers: ReadonlyArray<ProviderOffer> = []) {
  desktop.update = update;
  desktop.providers = providers;
  useColumnStore.setState({ project: null, stage: "awake" });
  route.thread = null;
  useUpdateWanted.setState({ wanted: false });
  useProviderRun.setState({ started: [], failures: {} });
  spies.download.mockClear();
  spies.install.mockClear();
  spies.openLink.mockClear();
  spies.updateProviders.mockClear();
  spies.newCellPane.mockClear();
}

const codex: ProviderOffer = {
  key: "mac:codex",
  name: "Codex",
  machine: null,
  from: "0.164.0",
  to: "0.166.0",
  updating: false,
  failure: null,
};

function Column() {
  return (
    <div style={{ display: "flex", width: 288, height: 640 }}>
      <Cells />
    </div>
  );
}

describe("the Cells' column", () => {
  it("gives Search and New Cell separate full-sized touch targets", async () => {
    const touch = async (enabled: boolean) => {
      await cdp().send("Emulation.setTouchEmulationEnabled", { enabled, maxTouchPoints: 1 });
    };
    await touch(true);
    await using _touch = { [Symbol.asyncDispose]: () => touch(false) };
    setup(null);
    await using screen = await render(<Column />);
    const search = screen.getByRole("button", { name: /^Search/ }).element();
    const create = screen.getByRole("button", { name: "New Cell" }).element();
    for (const button of [search, create]) {
      const box = button.getBoundingClientRect();
      expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
      for (const x of [box.left + 2, box.right - 2]) {
        expect(document.elementFromPoint(x, box.top + box.height / 2)?.closest("button")).toBe(
          button,
        );
      }
    }
  });

  it("opens on every Cell active, pins first then by the time each row shows, each saying where it stands", async () => {
    setup(null);
    await using screen = await render(<Column />);
    await expect
      .element(screen.getByRole("button", { name: /Active\s*5/ }))
      .toHaveAttribute("aria-pressed", "true");
    const awake = screen.getByRole("list", { name: "Active" });
    await expect.element(awake.getByText("Chat thread-w")).toBeInViewport();
    await expect.element(awake.getByText("5m").first()).toBeVisible();
    await expect.element(awake.getByText("shop").first()).toBeVisible();
    const rows = [...awake.element().querySelectorAll<HTMLElement>("[data-cells-row]")];
    expect(rows.map((row) => row.dataset.cellsThread)).toEqual([
      "thread-l1",
      "thread-l2",
      "thread-w",
      // Asking since the same minute: a tie stands by id.
      "thread-a",
      "thread-b",
    ]);
    // Each row: where its Cell stands at its title's end, its own words and time under it, the
    // time in the status's colour.
    const says = (id: string) => {
      const row = awake.element().querySelector<HTMLElement>(`[data-cells-thread="${id}"]`)!;
      return [
        row
          .querySelector("[data-cells-row-head] [data-cells-row-mark]")
          ?.getAttribute("aria-label"),
        row.querySelector("[data-cells-row-says] [data-cells-row-words]")?.textContent,
        getComputedStyle(row.querySelector("[data-cells-row-says] [data-cells-row-age]")!).color ===
          getComputedStyle(row.querySelector("[data-cells-row-mark]")!).color,
      ];
    };
    expect(says("thread-a")).toEqual([
      "Input",
      "Delete the 214 original PNGs once the WebP copies are in?",
      true,
    ]);
    expect(says("thread-w")).toEqual(["Flying", "thinking", true]);
    expect(says("thread-l2")).toEqual(["Landed", "Done: #309 merged", true]);
    // A seen landing is quiet: its icon and time in neutral ink, not the news's colour.
    expect(says("thread-l1")).toEqual(["Landed", "Done: #312 merged", true]);
    const markColour = (id: string) =>
      getComputedStyle(
        awake.element().querySelector(`[data-cells-thread="${id}"] [data-cells-row-mark]`)!,
      ).color;
    expect(markColour("thread-l1")).not.toBe(markColour("thread-l2"));
    // Only a flying Cell's row is lit, as on the phone: its field shows and its band crosses.
    const field = (id: string) =>
      awake.element().querySelector<HTMLElement>(`[data-cells-thread="${id}"] [data-cells-light]`)!;
    await vi.waitFor(() =>
      expect(field("thread-w").querySelector("[data-cells-band]")?.getAnimations()).toHaveLength(1),
    );
    expect(getComputedStyle(field("thread-w")).opacity).toBe("1");
    expect(field("thread-l2").querySelector("[data-cells-band]")?.getAnimations()).toHaveLength(0);
    await vi.waitFor(() => expect(getComputedStyle(field("thread-l2")).opacity).toBe("0"));
    // Every word stays inside its row.
    const list = awake.element().getBoundingClientRect();
    for (const row of rows) {
      const plate = row.querySelector<HTMLElement>("[data-cells-open]")!.getBoundingClientRect();
      expect(plate.right).toBeLessThanOrEqual(list.right);
      for (const text of row.querySelectorAll<HTMLElement>("[data-cells-row-lines] > * > *")) {
        expect(text.getBoundingClientRect().right).toBeLessThanOrEqual(plate.right);
      }
    }
  });

  it("shows the settled Cells, the latest first, a timed one by when it wakes", async () => {
    setup(null);
    await using screen = await render(<Column />);
    // Every stage counts: Asleep the 42 here, the 40 the server keeps back among them.
    await expect.element(screen.getByRole("button", { name: /^Input\s*\d+$/ })).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: /^Settled\s*42$/ }));
    const asleep = screen.getByRole("list", { name: "Settled" });
    await expect.element(asleep.getByText("Nightly report")).toBeVisible();
    await expect.element(asleep.getByText("Wakes in 3h")).toBeVisible();
    await expect.element(asleep.getByText("Bump dependencies")).toBeVisible();
    await expect.element(screen.getByText("40 more · search finds them")).toBeVisible();
  });

  it("settles an active Cell from its row, folding it away at once, and wakes a settled one", async () => {
    setup(null);
    spies.open.mockClear();
    // Each sleep runs until the test says how it ended.
    const sleeping: Array<(slept: boolean) => void> = [];
    spies.settle
      .mockReset()
      .mockImplementation(() => new Promise<boolean>((resolve) => sleeping.push(resolve)));
    spies.wake.mockReset().mockResolvedValue(true);
    // A sleep the test never ended would keep its Cell out of Active in the cases after it.
    await using _ended = {
      [Symbol.asyncDispose]: () =>
        act(async () => {
          for (const end of sleeping.splice(0)) end(false);
        }),
    };
    await using screen = await render(<Column />);
    await userEvent.click(screen.getByRole("button", { name: /Active\s*5/ }));
    const awake = screen.getByRole("list", { name: "Active" });
    await userEvent.hover(awake.getByText("Chat thread-l1"));
    await userEvent.click(awake.getByRole("button", { name: "Settle", exact: true }).first());
    expect(spies.settle).toHaveBeenCalledWith({ environmentId: "env", threadId: "thread-l1" });
    // Sleeping isn't opening: the row's own click stays put.
    expect(spies.open).not.toHaveBeenCalled();
    await expect.element(screen.getByRole("button", { name: /Active\s*4/ })).toBeVisible();
    // The fold's end, not its pace: a loaded Mac draws the transition's frames late.
    const leaving = document.querySelector('[data-cells-thread="thread-l1"]')!;
    for (const fold of leaving.closest("[data-cells-row]")!.getAnimations({ subtree: true })) {
      fold.finish();
    }
    expect(leaving.clientHeight).toBe(0);

    // A sleep that fails puts its Cell back.
    await act(async () => {
      for (const end of sleeping.splice(0)) end(false);
    });
    await expect.element(screen.getByRole("button", { name: /Active\s*5/ })).toBeVisible();
    await expect.element(awake.getByText("Chat thread-l1")).toBeVisible();

    await userEvent.click(screen.getByRole("button", { name: /^Settled\s*\d+$/ }));
    const asleep = screen.getByRole("list", { name: "Settled" });
    await userEvent.hover(asleep.getByText("Nightly report"));
    await userEvent.click(asleep.getByRole("button", { name: "Wake", exact: true }).first());
    // A timed sleep wakes with upstream's unsnooze.
    expect(spies.wake).toHaveBeenCalledWith({ environmentId: "env", threadId: "thread-z" }, true);
  });

  it("lights the chat in front, and steps through the open stage and its neighbours by key", async () => {
    setup(null);
    spies.open.mockClear();
    route.thread = "thread-l2";
    await using screen = await render(<Column />);
    const awake = screen.getByRole("list", { name: "Active" });
    const plate = (id: string) =>
      awake.element().querySelector(`[data-cells-thread="${id}"] [data-cells-open]`);
    await expect.element(awake.getByText("Chat thread-l2")).toBeVisible();
    expect(plate("thread-l2")?.getAttribute("aria-current")).toBe("true");
    expect(plate("thread-l1")?.getAttribute("aria-current")).toBeNull();
    // Active stands l1, l2, w, a, b: down from l2 is w, and down again, before the route has
    // caught up, a; up from there is w.
    await userEvent.keyboard("{Meta>}{Alt>}{ArrowDown}{/Alt}{/Meta}");
    expect(spies.open).toHaveBeenLastCalledWith({ environmentId: "env", threadId: "thread-w" });
    await userEvent.keyboard("{Meta>}{Alt>}{ArrowDown}{/Alt}{/Meta}");
    expect(spies.open).toHaveBeenLastCalledWith({ environmentId: "env", threadId: "thread-a" });
    route.thread = "thread-a";
    await userEvent.keyboard("{Meta>}{Alt>}{ArrowUp}{/Alt}{/Meta}");
    expect(spies.open).toHaveBeenLastCalledWith({ environmentId: "env", threadId: "thread-w" });
    route.thread = "thread-l2";
    // Sideways turns the stage, as two fingers do; the chat in front stays.
    spies.open.mockClear();
    await userEvent.keyboard("{Meta>}{Alt>}{ArrowLeft}{/Alt}{/Meta}");
    expect(useColumnStore.getState().stage).toBe("needs");
    expect(spies.open).not.toHaveBeenCalled();
    // Input's queue: the chat in front isn't in it, so down takes the longest waiting.
    await userEvent.keyboard("{Meta>}{Alt>}{ArrowDown}{/Alt}{/Meta}");
    expect(spies.open).toHaveBeenLastCalledWith({ environmentId: "env", threadId: "thread-a" });
  });

  it("settles the row under the pointer with S and wakes a settled one with A, showing the letter", async () => {
    setup(null);
    // The sleep runs until the test ends it, failed, so its Cell is back in Active for the cases
    // after it.
    const sleeping: Array<(slept: boolean) => void> = [];
    spies.settle
      .mockReset()
      .mockImplementation(() => new Promise<boolean>((resolve) => sleeping.push(resolve)));
    spies.wake.mockReset().mockResolvedValue(true);
    await using _ended = {
      [Symbol.asyncDispose]: () =>
        act(async () => {
          for (const end of sleeping.splice(0)) end(false);
        }),
    };
    await using screen = await render(<Column />);
    const awake = screen.getByRole("list", { name: "Active" });
    const column = document.querySelector("[data-stemcells-cells]")!;
    // Words being written keep their letters, wherever the pointer rests: a draft in the
    // composer (an editable, as upstream's is).
    const composer = document.createElement("div");
    composer.contentEditable = "true";
    document.body.append(composer);
    await using _composer = { [Symbol.asyncDispose]: async () => composer.remove() };
    composer.textContent = "draft";
    composer.focus();
    await userEvent.hover(awake.getByText("Chat thread-l1"));
    expect(column.hasAttribute("data-keys")).toBe(false);
    await userEvent.keyboard("s");
    expect(spies.settle).not.toHaveBeenCalled();
    // With nothing being written, the letter is the pointed-at row's act, shown beside it.
    composer.textContent = "";
    await userEvent.hover(awake.getByText("Chat thread-l2"));
    expect(column.hasAttribute("data-keys")).toBe(true);
    await expect
      .element(awake.getByRole("button", { name: "Settle", exact: true }).nth(1))
      .toHaveAttribute("aria-keyshortcuts", "S");
    await userEvent.keyboard("s");
    expect(spies.settle).toHaveBeenCalledWith({ environmentId: "env", threadId: "thread-l2" });
    // A is a settled row's: on an awake one it does nothing, and the keyboard has the floor
    // again until the pointer moves.
    await userEvent.keyboard("a");
    expect(spies.wake).not.toHaveBeenCalled();
    expect(column.hasAttribute("data-keys")).toBe(false);
    await userEvent.click(screen.getByRole("button", { name: /^Settled\s*\d+$/ }));
    const asleep = screen.getByRole("list", { name: "Settled" });
    await userEvent.hover(asleep.getByText("Nightly report"));
    await userEvent.keyboard("a");
    expect(spies.wake).toHaveBeenCalledWith({ environmentId: "env", threadId: "thread-z" }, true);
  });

  it("opens the thread's menu on a row, renames in the row, and marks a pin", async () => {
    setup(null);
    spies.menu.mockClear();
    spies.rename.mockClear();
    spies.open.mockClear();
    await using screen = await render(<Column />);
    const awake = screen.getByRole("list", { name: "Active" });
    await userEvent.click(awake.getByText("Chat thread-l1"), { button: "right" });
    await vi.waitFor(() => expect(spies.menu).toHaveBeenCalledTimes(1));
    expect(spies.menu.mock.calls[0]?.[0]).toBe("thread-l1");
    // A right-click is the menu's, never the row's open.
    expect(spies.open).not.toHaveBeenCalled();
    // The menu's Rename opens the row's title where it stands.
    const startRename = spies.menu.mock.calls[0]?.[2] as () => void;
    await act(async () => startRename());
    const field = awake.getByRole("textbox", { name: "Title" });
    await expect.element(field).toHaveValue("Chat thread-l1");
    await userEvent.clear(field);
    await userEvent.type(field, "Footer links{Enter}");
    expect(spies.rename).toHaveBeenCalledWith("Footer links");
    expect(spies.open).not.toHaveBeenCalled();
    await expect.element(awake.getByRole("textbox", { name: "Title" })).not.toBeInTheDocument();
    // Pins lead Active and say so, as the phone's do.
    const row = (id: string) => awake.element().querySelector(`[data-cells-thread="${id}"]`)!;
    expect(row("thread-l1").querySelector('[aria-label="Pinned"]')).not.toBeNull();
    expect(row("thread-w").querySelector('[aria-label="Pinned"]')).toBeNull();
  });

  it("opens a Cell's chat from its row", async () => {
    setup(null);
    spies.open.mockClear();
    await using screen = await render(<Column />);
    await userEvent.click(screen.getByRole("button", { name: /^Settled\s*\d+$/ }));
    await userEvent.click(screen.getByText("Bump dependencies"));
    expect(spies.open).toHaveBeenCalledWith({ environmentId: "env", threadId: "thread-s" });
  });
});

/**
 * Two fingers swipe the column a stage on (1) or back (-1) once it rests: a wheel event says the
 * fingers are on it, and its proxy lands a slot that way (`tabs/proxy.ts`).
 */
async function swipe(column: HTMLElement, way: 1 | -1) {
  await vi.waitFor(() => expect(column.hasAttribute("data-moving")).toBe(false), { timeout: 3000 });
  const slot = column.scrollWidth / SLOTS;
  column.dispatchEvent(new WheelEvent("wheel", { deltaX: way * 30, bubbles: true }));
  column.scrollTo({ left: (REST_SLOT + way) * slot, behavior: "instant" });
}

describe("the column's project filter", () => {
  it("shows one project's Cells; New Cell starts there", async () => {
    setup(null);
    await using screen = await render(<Column />);
    await userEvent.click(screen.getByRole("button", { name: "All projects" }));
    // The menu opens in a portal, outside the column.
    await userEvent.click(page.getByRole("menuitemradio", { name: "Shop" }));

    await expect.element(screen.getByRole("button", { name: /Active\s*5/ })).toBeVisible();
    // Shop's two asleep Cells are both listed; Harbor's forty the server keeps back aren't its.
    await expect.element(screen.getByText(/more · search finds them/)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "New Cell" }));
    expect(spies.newCellPane).toHaveBeenLastCalledWith({ id: "project-shop" });

    await userEvent.click(screen.getByRole("button", { name: "Shop" }));
    await userEvent.click(page.getByRole("menuitemradio", { name: "All projects" }));
    await expect.element(screen.getByRole("button", { name: "All projects" })).toBeVisible();
    await expect.element(screen.getByText("40 more · search finds them")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "New Cell" }));
    expect(spies.newCellPane).toHaveBeenLastCalledWith(null);
  });
});

/** Settings › Interface size as upstream applies it (appearanceFonts.ts): the root's font size. */
function interfaceSize(px: number): Disposable {
  const root = document.documentElement;
  const before = root.style.fontSize;
  root.style.fontSize = `${px}px`;
  return { [Symbol.dispose]: () => void (root.style.fontSize = before) };
}

describe("the column at another interface size", () => {
  it("grows its plates, spaces and words together with the app's type", async () => {
    setup(null);
    await using screen = await render(<Column />);
    const search = screen.container.querySelector<HTMLElement>("[data-cells-search]")!;
    const stage = screen.getByRole("button", { name: /Active\s*5/ }).element();
    const measure = () => ({
      plate: search.getBoundingClientRect().height,
      inset: Number.parseFloat(getComputedStyle(search).paddingInlineStart),
      corner: Number.parseFloat(getComputedStyle(search).borderTopLeftRadius),
      row: stage.getBoundingClientRect().height,
      words: Number.parseFloat(getComputedStyle(stage).fontSize),
    });
    expect(measure()).toEqual({ plate: 32, inset: 8, corner: 12, row: 32, words: 15 });

    using _size = interfaceSize(20);
    expect(measure()).toEqual({ plate: 40, inset: 10, corner: 15, row: 40, words: 18.75 });
  });
});

describe("the stages in a column too narrow for their words", () => {
  it("read their icons and counts, keep their names, and take their words back given room", async () => {
    setup(null);
    await using screen = await render(<Column />);
    const nav = screen.getByRole("navigation", { name: "Stages" });
    const frame = nav.element().closest("[data-stemcells-cells]")!.parentElement!;
    const asleep = screen.getByRole("button", { name: /^Settled\s*\d+$/ });
    await expect.element(nav).toHaveAttribute("data-form", "words");

    frame.style.width = "80px";
    await expect.element(nav).toHaveAttribute("data-form", "icons");
    const row = asleep.element();
    await expect
      .element(row.querySelector<HTMLElement>("[data-cells-stage-label]")!)
      .toHaveStyle({ opacity: "0" });
    await expect.element(row.querySelector<HTMLElement>("[data-cells-stage-count]")!).toBeVisible();
    await expect
      .element(row.querySelector<SVGElement>("[data-cells-stage-mark] svg")!)
      .toBeVisible();
    await expect.element(asleep).toBeInTheDocument();

    frame.style.width = "288px";
    await expect.element(nav).toHaveAttribute("data-form", "words");
  });

  it("fills the Active bolt and bolds Input and Settled while each stage is open", async () => {
    setup(null);
    await using screen = await render(<Column />);
    const input = screen.getByRole("button", { name: /^Input\s*\d+$/ });
    const active = screen.getByRole("button", { name: /^Active\s*\d+$/ });
    const settled = screen.getByRole("button", { name: /^Settled\s*\d+$/ });

    // Active opens filled; Input has its bare question-mark dot; Settled has its two-path ring check.
    expect(active.element().querySelector("[data-cells-stage-mark] path")).toHaveAttribute(
      "fill",
      "currentColor",
    );
    expect(input.element().querySelector("[data-cells-stage-mark] circle")).not.toBeNull();
    expect(settled.element().querySelectorAll("[data-cells-stage-mark] path")).toHaveLength(2);
    const settledRestStroke = settled
      .element()
      .querySelector("[data-cells-stage-mark] svg")
      ?.getAttribute("stroke-width");

    await settled.click();
    expect(active.element().querySelector("[data-cells-stage-mark] path")).toHaveAttribute(
      "fill",
      "none",
    );
    const settledOpenStroke = settled
      .element()
      .querySelector("[data-cells-stage-mark] svg")
      ?.getAttribute("stroke-width");
    expect(Number(settledOpenStroke)).toBeGreaterThan(Number(settledRestStroke));
  });
});

describe("swiping the column", () => {
  it("turns its stages in the line's order, either way, and holds at the first", async () => {
    setup(null);
    await using screen = await render(<Column />);
    const column = screen.container.querySelector<HTMLElement>("[data-stemcells-cells]")!;
    const open = (name: RegExp) =>
      expect.element(screen.getByRole("button", { name })).toHaveAttribute("aria-pressed", "true");

    await open(/Active\s*5/);
    await swipe(column, 1);
    await open(/^Settled\s*\d+$/);
    await expect.element(screen.getByText("Nightly report")).toBeInViewport();
    await swipe(column, -1);
    await open(/Active\s*5/);
    await swipe(column, -1);
    await open(/^Input\s*\d+$/);

    // Past the first stage the column gives a little, and comes back.
    await swipe(column, -1);
    await open(/^Input\s*\d+$/);
  });
});

describe("the column's word that Stemcells gets better", () => {
  it("says so with the pull requests the update brings, in place of upstream's pill", async () => {
    setup(available);
    await using screen = await render(<Column />);
    await expect
      .element(screen.getByRole("button", { name: `${APP_NAME} gets better, 5 changes` }))
      .toHaveTextContent(`${APP_NAME} gets better5`);
    await expect.element(screen.getByTestId("upstream-update-pill")).not.toBeInTheDocument();
  });

  it("lists what got better when hovered, each opening its pull request", async () => {
    setup(available);
    await using screen = await render(<Column />);
    await userEvent.hover(screen.getByRole("button", { name: /gets better/ }));
    // The list is a popup, outside the column.
    const change = page.getByRole("link", { name: "The left column is the Cells' line" });
    await expect.element(change).toBeVisible();
    await expect
      .element(page.getByRole("link", { name: "Aski stands in the phone's new chat" }))
      .toBeVisible();
    await expect.element(page.getByText("and 2 more")).toBeVisible();
    await userEvent.click(change);
    expect(spies.openLink).toHaveBeenCalledWith("https://github.com/example/stemcells/pull/302");
  });

  it("updates on one click: it gets the update ready, without a step of its own", async () => {
    setup(available);
    await using screen = await render(
      <>
        <UpdateDriver />
        <Column />
      </>,
    );
    await userEvent.hover(screen.getByRole("button", { name: /gets better/ }));
    await userEvent.click(page.getByRole("button", { name: "Update" }));
    await vi.waitFor(() => expect(spies.download).toHaveBeenCalledOnce());
  });

  it("waits for Cells at work before it restarts, and says so, unless told to now", async () => {
    setup({ ...available, status: "downloaded", downloadedVersion: available.availableVersion });
    await using stack = new AsyncDisposableStack();
    const before = streamState();
    stack.defer(() => {
      stream = before;
    });
    // A Cell a usage limit holds runs nothing a restart could stop: it isn't waited for.
    const held = { ...standing("thread-h", "working", ""), holds: "limit:claude:unknown" };
    stream = { ...before, cells: [...before.cells, held] };
    await using screen = await render(
      <>
        <UpdateDriver />
        <Column />
      </>,
    );
    await userEvent.hover(screen.getByRole("button", { name: /gets better/ }));
    await userEvent.click(page.getByRole("button", { name: "Update" }));
    // One Cell works and two hold their run on an ask: a restart would stop all three, and only
    // the flying one goes on by itself after it.
    await expect
      .element(screen.getByRole("button", { name: /Restarts once your Cells land/ }))
      .toBeVisible();
    await expect
      .element(
        page.getByText(
          "1 Cell is flying and 2 wait on your answer. Stemcells restarts once they land; Restart now stops them, and the flying Cell picks up where it left off.",
        ),
      )
      .toBeVisible();
    expect(spies.install).not.toHaveBeenCalled();
    await userEvent.click(page.getByRole("button", { name: "Restart now" }));
    await vi.waitFor(() => expect(spies.install).toHaveBeenCalledOnce());
  });

  it("says a provider's update the same way, in place of upstream's pill", async () => {
    setup(upToDate, [codex]);
    await using screen = await render(<Column />);
    await expect
      .element(screen.getByRole("button", { name: "Codex gets better, 1 change" }))
      .toBeVisible();
    await expect.element(screen.getByTestId("upstream-update-pill")).not.toBeInTheDocument();
    await userEvent.hover(screen.getByRole("button", { name: /gets better/ }));
    await expect.element(page.getByText("0.164.0 → 0.166.0")).toBeVisible();
  });

  it("takes the providers and the app on one click, the providers at once", async () => {
    setup(available, [codex]);
    await using screen = await render(
      <>
        <UpdateDriver />
        <Column />
      </>,
    );
    await userEvent.hover(
      screen.getByRole("button", { name: `${APP_NAME} and Codex get better, 6 changes` }),
    );
    await userEvent.click(page.getByRole("button", { name: "Update" }));
    expect(spies.updateProviders).toHaveBeenCalledOnce();
    await vi.waitFor(() => expect(spies.download).toHaveBeenCalledOnce());
  });

  it("is nowhere while the app is up to date, and the foot keeps upstream's pill", async () => {
    setup(upToDate);
    await using screen = await render(<Column />);
    await expect.element(screen.getByTestId("upstream-update-pill")).toBeInTheDocument();
    await expect
      .element(screen.getByRole("button", { name: /gets better/ }))
      .not.toBeInTheDocument();
  });
});

// The warning says when a machine is short on memory or overloaded; low disk is ours to say.
describe("the column's foot", () => {
  it("carries T3's machine-load warning, which says itself when a machine strains", async () => {
    setup(upToDate);
    await using screen = await render(<Column />);
    await expect.element(screen.getByTestId("upstream-load-warning")).toBeInTheDocument();
  });
});

describe("a Cell moving along the line", () => {
  /** The stream with each listed Cell at `stage`, and the asks of those that stopped asking gone. */
  const moved = (
    before: ReturnType<typeof streamState>,
    to: Record<string, CellStanding["stage"]>,
  ) => ({
    ...before,
    needs: before.needs.filter((need) => to[need.threadId] === undefined),
    cells: before.cells.map((cell) =>
      to[cell.threadId] === undefined ? cell : { ...cell, stage: to[cell.threadId]! },
    ),
  });

  it("counts a Cell a usage limit holds in Active, in its place, under a head saying what holds it", async () => {
    setup(null);
    await using screen = await render(<Column />);
    await using stack = new AsyncDisposableStack();
    const before = streamState();
    stack.defer(() => {
      stream = before;
      useColumnStore.setState({ stage: "awake" });
    });
    const key = "limit:claude:unknown";
    const since = "2026-10-26T10:00:00.000Z";
    await act(() => {
      stream = {
        ...before,
        cells: before.cells.map((cell) =>
          cell.threadId === "thread-w" ? { ...cell, holds: key } : cell,
        ),
        conditions: [
          {
            key,
            kind: "limit",
            providerInstanceId: "claude",
            resetAt: null,
            since,
            waits: "you",
            cells: [
              {
                threadId: "thread-w",
                projectId: "project-shop",
                title: "Chat thread-w",
                runId: "run-w",
                since,
                carriesOn: false,
              },
            ],
          },
        ],
      };
      changes.tell();
    });
    await expect
      .element(screen.getByRole("button", { name: /Active\s*1 holding\s*5/ }))
      .toBeVisible();
    await expect.element(screen.getByText("no reset stated")).toBeVisible();
    const awake = screen.getByRole("list", { name: "Active" });
    await expect.element(awake.getByText("Chat thread-w")).toBeInViewport();
    // Held, it isn't flying: no band, a resting light.
    expect(
      awake.element().querySelector<HTMLElement>('[data-cells-thread="thread-w"] [data-cells-open]')
        ?.dataset.light,
    ).toBe("seen");
  });

  it("moves no row when a Cell lands or asks: only its light changes", async () => {
    setup(null);
    await using screen = await render(<Column />);
    await using stack = new AsyncDisposableStack();
    const before = streamState();
    stack.defer(() => {
      stream = before;
      useColumnStore.setState({ stage: "awake" });
    });
    const order = () =>
      [...document.querySelectorAll<HTMLElement>('[aria-label="Active"] [data-cells-row]')].map(
        (row) => row.dataset.cellsThread,
      );
    await expect.element(screen.getByRole("button", { name: /Active\s*5/ })).toBeVisible();
    const was = order();
    await act(() => {
      stream = moved(before, { "thread-w": "done", "thread-l2": "needs-you" });
      changes.tell();
    });
    await vi.waitFor(() =>
      expect(
        document.querySelector<HTMLElement>('[data-cells-thread="thread-w"] [data-cells-open]')
          ?.dataset.light,
      ).toBe("seen"),
    );
    expect(order()).toEqual(was);
    expect(document.querySelector("[data-cells-hop]")).toBeNull();
  });

  it("stands a planned row under the pin, and the machine's row takes it over in place", async () => {
    setup(null);
    await using screen = await render(<Column />);
    await using stack = new AsyncDisposableStack();
    const before = streamState();
    stack.defer(() => {
      stream = before;
      clearPlannedRows("plan");
    });
    const rows = () => [
      ...document.querySelectorAll<HTMLElement>('[aria-label="Active"] [data-cells-row]'),
    ];
    await expect.element(screen.getByRole("button", { name: /Active\s*5/ })).toBeVisible();
    await act(() => setPlannedRows("plan", [planned("thread-new")]));
    await vi.waitFor(() =>
      expect(
        rows()
          .slice(0, 2)
          .map((row) => row.dataset.cellsThread),
      ).toEqual(["thread-l1", "thread-new"]),
    );
    const row = rows()[1]!;
    expect(row.dataset.born).toBe("");
    // From its first frame it reads as any row: its title, and none of its Cell's name or model.
    expect(row.querySelector("[data-cells-row-title]")?.textContent).toBe("Rework the film page");
    expect(row.querySelector("[data-cells-birth]")).toBeNull();
    expect(row.querySelector("[data-cells-act]")).toBeNull();
    // The plan's Cell is not one of the machine's yet: Awake counts what it lists.
    await expect.element(screen.getByRole("button", { name: /Active\s*5/ })).toBeVisible();

    await act(() => {
      stream = { ...before, cells: [...before.cells, standing("thread-new", "working", "")] };
      changes.tell();
    });
    await vi.waitFor(() =>
      expect(row.querySelector<HTMLElement>("[data-cells-open]")?.dataset.light).toBe("flying"),
    );
    expect(rows()[1]).toBe(row);
    expect(row.isConnected).toBe(true);
    expect(row.dataset.born).toBe("");
    expect(rows().filter((each) => each.dataset.cellsThread === "thread-new")).toHaveLength(1);
    expect(row.querySelector("[data-cells-act]")).not.toBeNull();
  });

  it("hops a Cell the person woke into Active's count, and is gone once it lands", async () => {
    setup(null);
    spies.wake.mockReset().mockResolvedValue(true);
    useColumnStore.setState({ stage: "asleep" });
    await using screen = await render(<Column />);
    await using stack = new AsyncDisposableStack();
    const before = streamState();
    stack.defer(() => {
      stream = before;
    });
    const asleep = screen.getByRole("list", { name: "Settled" });
    await userEvent.hover(asleep.getByText("Nightly report"));
    await userEvent.click(asleep.getByRole("button", { name: "Wake", exact: true }).first());
    await act(() => {
      stream = { ...before, cells: [...before.cells, standing("thread-z", "working", "")] };
      changes.tell();
    });
    await expect.element(screen.getByRole("button", { name: /Active\s*6/ })).toBeVisible();
    await vi.waitFor(() => expect(document.querySelector("[data-cells-hop]")).not.toBeNull());
    await vi.waitFor(() => expect(document.querySelector("[data-cells-hop]")).toBeNull());
  });
});
