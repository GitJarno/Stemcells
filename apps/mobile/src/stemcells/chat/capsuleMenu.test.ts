import { expect, it } from "vite-plus/test";

import { cellMenuActions, type CellMenuState } from "./capsuleMenu";

const awake: CellMenuState = {
  asleep: null,
  sleeps: true,
  snoozable: true,
  pins: true,
  pinned: false,
  moves: false,
  running: false,
};
const presets = [{ id: "1h", label: "In an hour", whenLabel: "15:00" }];

/** Each section's actions by id, a submenu's after a colon. */
function ids(state: CellMenuState) {
  return cellMenuActions(state, presets).map((section) =>
    (section.subactions ?? []).map((action) =>
      action.subactions === undefined
        ? action.id
        : `${action.id}: ${action.subactions.map((sub) => sub.id).join(" ")}`,
    ),
  );
}

it.each([
  [
    "an awake Cell sleeps or snoozes, then is renamed or pinned",
    awake,
    [
      ["sleep", "snooze: snooze:1h snooze:custom"],
      ["rename", "pin"],
    ],
  ],
  ["an asleep Cell only wakes", { ...awake, asleep: "settled" }, [["wake"], ["rename", "pin"]]],
  ["a snoozed Cell wakes too", { ...awake, asleep: "snoozed" }, [["wake"], ["rename", "pin"]]],
  [
    "a pinned Cell unpins",
    { ...awake, pinned: true },
    [
      ["sleep", expect.any(String)],
      ["rename", "unpin"],
    ],
  ],
  [
    "a Cell its machine can move continues on another machine",
    { ...awake, moves: true },
    [
      ["sleep", expect.any(String)],
      ["rename", "pin", "continue"],
    ],
  ],
  [
    "a machine that neither sleeps, snoozes nor pins its Cells leaves renaming",
    { ...awake, sleeps: false, snoozable: false, pins: false },
    [["rename"]],
  ],
] as const)("%s", (_, state, expected) => {
  expect(ids(state)).toEqual(expected);
});

it("waits for a turn to end before it continues on another machine", () => {
  const offer = (running: boolean) =>
    cellMenuActions({ ...awake, moves: true, running }, presets)
      .flatMap((section) => section.subactions ?? [])
      .find((action) => action.id === "continue");
  expect(offer(true)?.attributes?.disabled).toBe(true);
  expect(offer(false)?.attributes?.disabled).toBe(false);
});

it("uses the completion check for Settle and the bolt for Wake", () => {
  const actions = (state: CellMenuState) =>
    cellMenuActions(state, presets).flatMap((section) => section.subactions ?? []);
  expect(actions(awake).find((action) => action.id === "sleep")?.image).toBe("checkmark.circle");
  expect(
    actions({ ...awake, asleep: "settled" }).find((action) => action.id === "wake")?.image,
  ).toBe("bolt");
});
