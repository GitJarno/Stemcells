// What a row of upstream's feed says of the person's own message, for the send to pin it
// (`send/pin.ts`): the feed's list holds rows of every kind, and is handed them untyped.
import type { GroupedThreadFeedRow } from "../../features/threads/pending-thread-feed";
import type { SentMessage } from "../send/launch";

type MessageRow = Extract<GroupedThreadFeedRow, { readonly type: "message" }>;

/** The person's message the feed row `row` draws, or null for any other row. */
export function sentMessageOf(row: unknown): SentMessage | null {
  const { type, message } = (row ?? {}) as Partial<MessageRow>;
  if (type !== "message" || message?.role !== "user") return null;
  return { id: message.id, text: message.text, createdAt: message.createdAt };
}
