// The send's launch (`motion/sendFlight.ts`): what the composer held as Send was pressed, kept
// until the new message in the feed takes it, or until it goes stale and its ghost leaves. Where
// it left from is measured on the UI thread (`targets.ts`, `FLIGHT_FROM`).
import { SEND_FLIGHT } from "../line/kit";

export interface TypedLook {
  readonly fontSize: number;
  readonly lineHeight: number;
  readonly fontFamily: string | undefined;
}

export interface Launch {
  readonly id: number;
  readonly threadKey: string;
  readonly draftKey: string;
  readonly text: string;
  /** The typed words' type, or null for a send of pictures alone. */
  readonly look: TypedLook | null;
  readonly pictures: ReadonlyArray<{ readonly key: string; readonly uri: string }>;
  readonly at: number;
}

let next = 1;
let current: Launch | null = null;
let taken: number | null = null;
let takenBy: string | null = null;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((listener) => listener());

export function launch(fields: Omit<Launch, "id" | "at">, at = Date.now()): Launch {
  current = { ...fields, id: next++, at };
  taken = null;
  takenBy = null;
  changed();
  return current;
}

/** The launch a new message takes: the newest send, while fresh, by one message only. */
export function takeLaunch(messageId: string, now = Date.now()): Launch | null {
  if (current === null) return null;
  if (taken === current.id) return takenBy === messageId ? current : null;
  if (now - current.at > SEND_FLIGHT.longest) return null;
  taken = current.id;
  takenBy = messageId;
  return current;
}

/** The launch now flying, if a message took it. */
export function flyingLaunch(): Launch | null {
  return current !== null && taken === current.id ? current : null;
}

export function endLaunch(id: number): void {
  if (current?.id !== id) return;
  current = null;
  taken = null;
  takenBy = null;
  changed();
}

export const launchNow = (): Launch | null => current;

export function subscribeLaunch(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
