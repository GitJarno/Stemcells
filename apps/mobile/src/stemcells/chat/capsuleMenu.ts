// What a Cell's capsule over its chat offers when pressed: first its stage (Sleep, or Wake, and
// Snooze), the verbs a person reaches for when a Cell lands, then its name and its place on
// the list. The home row's own actions run them (`CellMenu.tsx`).

import type { MenuAction } from "@react-native-menu/menu";

import { CELL_MENU_WORDS, SLEEP, WAKE } from "../../../../../stemcells/words/awake.ts";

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
  if (state.asleep !== null) stage.push({ id: "wake", title: WAKE, image: "sun.max" });
  else {
    if (state.sleeps) stage.push({ id: "sleep", title: SLEEP, image: "moon.zzz" });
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
  return [
    ...(stage.length === 0
      ? []
      : [{ id: "stage", title: "", displayInline: true, subactions: stage }]),
    { id: "place", title: "", displayInline: true, subactions: place },
  ];
}
