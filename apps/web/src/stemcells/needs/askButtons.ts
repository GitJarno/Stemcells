/**
 * The buttons of the ask a Cell's chat ends on: the card's own options, less those that take
 * words, which the composer answers, and Skip for Nothing to do: in its own chat a Cell the
 * person passes over stays awake.
 */
import { LATER, NOTHING_TO_DO, SKIP, type Card, type CardOption } from "./card";

export interface AskButtons {
  /** The first button, drawn primary: never a Skip or an allow. */
  readonly primary: CardOption | null;
  readonly rest: ReadonlyArray<CardOption>;
  /** Later: Not now. */
  readonly notNow: CardOption | null;
}

export function askButtonsOf(card: Card): AskButtons {
  const shown = card.options
    .filter((option) => option.words === null)
    .map((option) => (option.id === NOTHING_TO_DO ? SKIP : option));
  const first = shown[0];
  const primary = first !== undefined && first !== SKIP && !first.allows ? first : null;
  return {
    primary,
    rest: primary === null ? shown : shown.slice(1),
    notNow: card.later ? LATER : null,
  };
}
