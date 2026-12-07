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

/**
 * Whether the user message at `index` immediately follows a tight intra-turn row (`mb-1`, 4 pt)
 * rather than a finished assistant turn (`mb-5`, 20 pt) or a grouped user message: a mid-turn
 * steer, a streaming/progress assistant reply, or a work/fold row.
 */
export function needsTurnGap<ItemT>(
  data: ReadonlyArray<ItemT>,
  index: number,
  itemType?: (item: ItemT, index: number) => string | undefined,
): boolean {
  if (index <= 0 || index >= data.length) return false;
  const row = data[index] as Partial<MessageRow> | undefined;
  if (row?.type !== "message" || row.message?.role !== "user") return false;
  if (row.userMessageGrouping?.groupedWithPrevious === true) return false;
  const previous = data[index - 1] as Partial<GroupedThreadFeedRow> | undefined;
  if (previous === undefined) return false;
  if (previous.type !== "message") return true;
  if (previous.message?.role !== "assistant") return false;
  if (itemType?.(data[index - 1]!, index - 1) === "message:assistant-progress") return true;
  if (previous.message.streaming === true) return true;
  if (row.message.inputIntent === "steer") return true;
  return row.message.runId !== undefined && previous.message.runId === row.message.runId;
}
