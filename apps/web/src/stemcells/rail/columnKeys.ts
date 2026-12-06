/**
 * The column's keys, in either layout, each a click on a row (`stemcells/docs/interaction.md`).
 * ⌥⌘ is the free pair: ⌥↑ is T3's (a queued message), ⌃↑ the Mac's Mission Control, ⌘↑ the
 * caret's. S and A are the pointed-at row's own act, on the keyboard's left where the hand is.
 */
import { useLayoutEffect, useRef } from "react";

import { viewerHearsFirst } from "../media/viewer";
import {
  isCommandPaletteOpen,
  isModelPickerOpen,
  isTerminalFocused,
  shortcutMatcher,
} from "../upstream/keys";
import { isElectron } from "../upstream/rail";
import { useRouteThreadReader } from "../upstream/routes";
import { COLUMN_STAGES, type ColumnStage } from "./column";

type Ref = { readonly environmentId: string; readonly threadId: string };

export type Step = 1 | -1;

/** The Cell `step` from `current`; from outside the list, ↓ takes its first and ↑ its last. */
export function stepFrom(
  rows: ReadonlyArray<string>,
  current: string | null,
  step: Step,
): string | null {
  if (rows.length === 0) return null;
  const at = current === null ? -1 : rows.indexOf(current);
  if (at === -1) return (step === 1 ? rows[0] : rows.at(-1)) ?? null;
  return rows[at + step] ?? null;
}

/** The stage `step` along the line's order; none past either end. */
export function turnFrom(stage: ColumnStage, step: Step): ColumnStage | null {
  return COLUMN_STAGES[COLUMN_STAGES.indexOf(stage) + step] ?? null;
}

type Act =
  | { readonly kind: "step"; readonly step: Step }
  | { readonly kind: "turn"; readonly step: Step }
  | { readonly kind: "jump"; readonly index: number };

const KEYS: ReadonlyArray<{
  readonly matches: (event: KeyboardEvent) => boolean;
  readonly act: Act;
}> = [
  { matches: shortcutMatcher("mod+alt+arrowdown"), act: { kind: "step", step: 1 } },
  { matches: shortcutMatcher("mod+alt+arrowup"), act: { kind: "step", step: -1 } },
  // A browser keeps ⌥⌘← → and ⌘1–⌘9 for its own tabs, so only the desktop app takes them, as
  // T3's thread jumps do.
  ...(isElectron
    ? [
        { matches: shortcutMatcher("mod+alt+arrowright"), act: { kind: "turn", step: 1 } as const },
        { matches: shortcutMatcher("mod+alt+arrowleft"), act: { kind: "turn", step: -1 } as const },
        ...Array.from({ length: 9 }, (_, index) => ({
          matches: shortcutMatcher(`mod+${index + 1}`),
          act: { kind: "jump", index } as const,
        })),
      ]
    : []),
];

/** The open stage and what each stage lists, as the column draws them now. */
export interface ColumnKeyFacts {
  readonly stage: ColumnStage;
  readonly rows: Readonly<Record<ColumnStage, ReadonlyArray<Ref>>>;
}

/** What a key asks of the column, or null when it asks nothing it can do. */
export function actOn(
  act: Act,
  facts: ColumnKeyFacts,
  current: string | null,
):
  | { readonly kind: "open"; readonly cell: Ref }
  | { readonly kind: "turn"; readonly stage: ColumnStage }
  | null {
  const rows = facts.rows[facts.stage];
  if (act.kind === "turn") {
    const stage = turnFrom(facts.stage, act.step);
    return stage === null ? null : { kind: "turn", stage };
  }
  const threadId =
    act.kind === "jump"
      ? (rows[act.index]?.threadId ?? null)
      : stepFrom(
          rows.map((row) => row.threadId),
          current,
          act.step,
        );
  const cell = rows.find((row) => row.threadId === threadId);
  return cell === undefined || threadId === current ? null : { kind: "open", cell };
}

/** Scrolls the open stage's list just enough to show the row, never the stages sideways. */
function bringIntoView(stage: ColumnStage, threadId: string): void {
  const page = document.querySelector(`[data-cells-page="${stage}"]`);
  const row = page?.querySelector(`[data-cells-thread="${CSS.escape(threadId)}"]`);
  if (!page || !row) return;
  const pageBox = page.getBoundingClientRect();
  const rowBox = row.getBoundingClientRect();
  if (rowBox.top < pageBox.top) page.scrollTop -= pageBox.top - rowBox.top;
  else if (rowBox.bottom > pageBox.bottom) page.scrollTop += rowBox.bottom - pageBox.bottom;
}

/**
 * Hears the column's keys while `heard`, before the chats do. A held ⌥⌘↓ runs on down the list,
 * a row a repeat.
 */
export function useColumnKeys(props: {
  facts: ColumnKeyFacts;
  heard: boolean;
  onTurn: (stage: ColumnStage) => void;
  onOpen: (cell: Ref) => void;
}): void {
  const routeThread = useRouteThreadReader();
  const latest = useRef({ ...props, routeThread });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Point the key listener at this render's rows and handlers.
  useLayoutEffect(() => {
    latest.current = { ...props, routeThread };
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Attach the window's keydown listener; remove on unmount.
  useLayoutEffect(() => {
    // The Cell a key just opened: a repeat may come before the route names it.
    let opened: { readonly threadId: string; readonly at: number } | null = null;
    const onKeyDown = (event: KeyboardEvent) => {
      const { facts, heard, onTurn, onOpen } = latest.current;
      if (!heard || event.defaultPrevented || viewerHearsFirst(event)) return;
      if (isCommandPaletteOpen() || isModelPickerOpen() || isTerminalFocused()) return;
      const key = KEYS.find((candidate) => candidate.matches(event));
      if (!key) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.repeat && key.act.kind !== "step") return;
      const routed = latest.current.routeThread();
      const current =
        opened !== null && opened.threadId !== routed && event.timeStamp - opened.at < ROUTE_LAG_MS
          ? opened.threadId
          : routed;
      const asked = actOn(key.act, facts, current);
      if (asked === null) return;
      if (asked.kind === "turn") return onTurn(asked.stage);
      opened = { threadId: asked.cell.threadId, at: event.timeStamp };
      onOpen(asked.cell);
      bringIntoView(facts.stage, asked.cell.threadId);
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, []);
}

/** How long a Cell a key opened stands for the route, while the route catches up. */
const ROUTE_LAG_MS = 500;

/** The letters of a pointed-at row's act: S settles an awake Cell, A wakes a settled one. */
export const ACT_KEYS = { settle: "S", wake: "A" } as const;

/** Words are being written where the focus is: a letter there is the writer's. */
function writing(): boolean {
  if (isTerminalFocused()) return true;
  const focused = document.activeElement;
  if (focused instanceof HTMLInputElement || focused instanceof HTMLTextAreaElement) return true;
  // The composer: a draft in it is being written, an empty one isn't.
  return focused instanceof HTMLElement && focused.isContentEditable
    ? (focused.textContent ?? "").trim() !== ""
    : false;
}

/**
 * S or A runs the act of the row under the pointer, as a click on it does, while `heard`. Only
 * once the pointer has moved since the last key, and never over words being written: a letter
 * typed with the pointer resting on the column stays the writer's. The column says when the
 * letters are live (`data-keys`), which shows each act's letter beside it.
 */
export function useHoverKeys(column: HTMLElement | null, heard: boolean): void {
  const latestHeard = useRef(heard);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Point the listeners at this render's standing.
  useLayoutEffect(() => {
    latestHeard.current = heard;
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Attach the column's pointer and the window's key listeners; remove on unmount.
  useLayoutEffect(() => {
    if (column === null) return;
    let pointed = false;
    const live = () => pointed && latestHeard.current && !writing();
    const show = () => column.toggleAttribute("data-keys", live());
    const onPointerMove = () => {
      if (pointed) return;
      pointed = true;
      show();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || viewerHearsFirst(event)) return;
      const bare = !event.metaKey && !event.ctrlKey && !event.altKey && !event.shiftKey;
      const act =
        bare && live() && !isCommandPaletteOpen() && !isModelPickerOpen()
          ? column.querySelector<HTMLButtonElement>(
              `[data-cells-row]:not([data-leaving]) [data-cells-open]:hover [data-cells-act][aria-keyshortcuts="${CSS.escape(event.key.toUpperCase())}"]`,
            )
          : null;
      if (act === null) {
        // Any other key gives the floor back to the keyboard until the pointer moves again.
        if (pointed) {
          pointed = false;
          show();
        }
        return;
      }
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!event.repeat) act.click();
    };
    column.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      column.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("keydown", onKeyDown, true);
      column.removeAttribute("data-keys");
    };
  }, [column]);
}
