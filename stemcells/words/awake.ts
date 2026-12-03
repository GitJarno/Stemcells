/**
 * The stages a person reads and the verbs between them. Flying and Landed are an awake Cell's
 * own state (`cells.ts`); Input lists the awake Cells that ask, longest waiting first.
 */
import { FLYING } from "./cells.ts";

export const STAGE_WORDS = { needs: "Input", awake: "Awake", asleep: "Asleep" } as const;

/** The search's button beside the stages. */
export const SEARCH_CELLS = "Search Cells";

/** The Mac column's foot button that opens upstream's list in its place: every chat, by its project. */
export const ALL_CHATS = "All chats, by project";

/** What an awake row's status icon says, to one who can't see it. */
export const STATUS_WORDS = {
  working: FLYING,
  input: "Input",
  approval: "Approval",
  done: "Landed",
} as const;

/** A row's second line, where no status icon speaks: a seen landing, a held, asleep or starting Cell. */
export const LINE_WORDS = {
  seen: "Landed",
  holding: "Holding",
  asleep: "Asleep",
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

/** Putting a Cell away and bringing it back. Putting it away until a time is upstream's own Snooze. */
export const SLEEP = "Sleep";
export const WAKE = "Wake";

/** What a Cell's capsule over its chat offers beside Sleep and Wake (`chat/CellMenu.tsx`). */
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
  awake: "No Cells awake.",
  asleep: "No Cells asleep.",
} as const;

/** A timed sleep's row, in place of its time: when it wakes. */
export const wakesWords = (when: string) => `Wakes ${when}`;

/** How many of a project's Cells are awake, where a new Cell's project is chosen: "2 awake". */
export const awakeCount = (count: number) => `${count} awake`;
