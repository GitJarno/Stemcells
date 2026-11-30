/**
 * The words on an asking row's second line: what its Cell asks, in one line. Pure.
 */
import { cardOf } from "../needs/card";
import { plainOf } from "../needs/inline";
import type { Need } from "../needs/wire";

/** A text's first line that says anything, its spaces folded, so it fits one row. */
const oneLine = (text: string): string =>
  text
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim())
    .find((line) => line !== "") ?? "";

/**
 * What a Cell asks, as its row says it: the command or file an approval names, else the ask's
 * own headline, its question where it has one.
 */
export function askWords(need: Need, now: number): string {
  const prompt = need.kind === "permission" ? (need.request?.prompt ?? null) : null;
  const said = prompt === null ? "" : oneLine(prompt);
  return said !== "" ? said : oneLine(plainOf(cardOf(need, now).headline));
}

/** Each asking Cell's oldest ask in words, by the Cell the ask stops (a Subcell's, its parent). */
export function asksByCell(needs: Iterable<Need>, now: number): ReadonlyMap<string, string> {
  const oldest = new Map<string, Need>();
  for (const need of needs) {
    const cell = need.parentThreadId ?? need.threadId;
    const before = oldest.get(cell);
    if (before === undefined || need.since < before.since) oldest.set(cell, need);
  }
  return new Map([...oldest].map(([cell, need]) => [cell, askWords(need, now)]));
}
