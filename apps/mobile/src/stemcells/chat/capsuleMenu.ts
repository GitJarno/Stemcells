// What a Cell's capsule over its chat offers when pressed: first its stage (Settle, or Wake, and
// Snooze), the verbs a person reaches for when a Cell lands, then its name, its place on the list
// and its machine. The home row's own actions run them (`CellMenu.tsx`). A menu's image is an SF
// Symbol's name, never a drawing, so the stages' glyphs stand as their nearest symbols.

import type { MenuAction } from "@react-native-menu/menu";

import { CELL_MENU_WORDS, SETTLE, WAKE } from "../../../../../stemcells/words/awake.ts";

export interface CellMenuState {
  /** Why it's asleep, or null while it's awake. */
  readonly asleep: "settled" | "snoozed" | null;
  /** Its machine puts Cells to sleep. */
  readonly sleeps: boolean;
  /** Its machine snoozes and nothing it waits on would wake it at once. */
  readonly snoozable: boolean;
  /** Its machine pins Cells, and whether this one is. */
  readonly pins: boolean;
  readonly pinned: boolean;
  /** Its machine moves Cells to a linked one, and no move of it is waiting or under way. */
  readonly moves: boolean;
  /** A turn runs: its machine refuses a move until it ends. */
  readonly running: boolean;
}

export interface CellSnoozePreset {
  readonly id: string;
  readonly label: string;
  readonly whenLabel: string;
}

export const SNOOZE_PREFIX = "snooze:";
export const CUSTOM_SNOOZE = `${SNOOZE_PREFIX}custom`;

export function cellMenuActions(
  state: CellMenuState,
  presets: ReadonlyArray<CellSnoozePreset>,
): MenuAction[] {
  const stage: MenuAction[] = [];
  if (state.asleep !== null) stage.push({ id: "wake", title: WAKE, image: "bolt" });
  else {
    if (state.sleeps) stage.push({ id: "sleep", title: SETTLE, image: "checkmark.circle" });
    if (state.snoozable)
      stage.push({
        id: "snooze",
        title: CELL_MENU_WORDS.snooze,
        image: "clock",
        subactions: [
          ...presets.map((preset) => ({
            id: `${SNOOZE_PREFIX}${preset.id}`,
            title: preset.label,
            subtitle: preset.whenLabel,
          })),
          { id: CUSTOM_SNOOZE, title: CELL_MENU_WORDS.custom },
        ],
      });
  }
  const place: MenuAction[] = [{ id: "rename", title: CELL_MENU_WORDS.rename, image: "pencil" }];
  if (state.pins)
    place.push(
      state.pinned
        ? { id: "unpin", title: CELL_MENU_WORDS.unpin, image: "pin.slash" }
        : { id: "pin", title: CELL_MENU_WORDS.pin, image: "pin" },
    );
  if (state.moves)
    place.push({
      id: "continue",
      title: CELL_MENU_WORDS.continue,
      image: "arrow.up.right",
      attributes: { disabled: state.running },
    });
  return [
    ...(stage.length === 0
      ? []
      : [{ id: "stage", title: "", displayInline: true, subactions: stage }]),
    { id: "place", title: "", displayInline: true, subactions: place },
  ];
}
