/**
 * The stages a person reads and the verbs between them. Flying and Landed are an active Cell's
 * own state (`cells.ts`); Input lists the active Cells that ask, longest waiting first. The ids
 * stay `awake` and `asleep`: stored and sent, never read.
 */
import { FLYING } from "./cells.ts";

export const STAGE_WORDS = { needs: "Input", awake: "Active", asleep: "Settled" } as const;

/** The search's button beside the stages. */
export const SEARCH_CELLS = "Search Cells";

/** The Mac column's foot button that opens upstream's list in its place: every chat, by its project. */
export const ALL_CHATS = "All chats, by project";

/** The column's foot switch between the Mac's layouts (`tabs/oneChat.ts`), and what each is. */
export const PANES_WORDS = {
  label: "Panes",
  on: "On · tabs, Cells side by side",
  off: "Off · one chat at a time",
} as const;

/** What an active row's status icon says, to one who can't see it. */
export const STATUS_WORDS = {
  working: FLYING,
  input: "Input",
  approval: "Approval",
  done: "Landed",
} as const;

/** A row's second line, where no status icon speaks: a seen landing, a held, settled or starting Cell. */
/** What the mark on a pinned row says, to one who can't see it. */
export const PINNED = "Pinned";

export const LINE_WORDS = {
  seen: "Landed",
  holding: "Holding",
  asleep: "Settled",
  starting: "Starting",
} as const;

/** What a flying Cell is doing, after its row's Flying (`cell/activity.ts`). */
export const ACTIVITY_WORDS = {
  thinking: "thinking",
  reading: "reading",
  searching: "searching",
  editing: "editing",
  delegating: "its Subcells at work",
  running: "running a command",
  testing: "testing",
  building: "building",
  shipping: "shipping",
  waiting: "waiting",
  browsing: "browsing",
} as const;

/** Settling a Cell (its work done) and waking it. Settling it until a time is upstream's own Snooze. */
export const SETTLE = "Settle";
export const WAKE = "Wake";

/** What a Cell's capsule over its chat offers beside Settle and Wake (`chat/CellMenu.tsx`). */
export const CELL_MENU_WORDS = {
  snooze: "Snooze",
  custom: "Custom…",
  rename: "Rename",
  pin: "Pin",
  unpin: "Unpin",
  /** As the phone's row menu and handoff sheet say it. */
  continue: "Continue on another machine",
} as const;

export const EMPTY_WORDS = {
  needs: "Nothing needs you.",
  awake: "No active Cells.",
  asleep: "Nothing settled yet.",
} as const;

/** A snoozed Cell's row, in place of its time: when it wakes. */
export const wakesWords = (when: string) => `Wakes ${when}`;

/** How many of a project's Cells are active, where a new Cell's project is chosen: "2 active". */
export const activeCount = (count: number) => `${count} active`;
