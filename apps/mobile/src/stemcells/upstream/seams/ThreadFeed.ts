// Everything of ours `features/threads/ThreadFeed.tsx` draws, through its one import on its
// first line (`stemcells/seams.md`, One import per hot file).
import { entering as systemEntering } from "../../home/listMotion";
import { sentEntering } from "../../send/entering";
import type { SentMessage } from "../../send/launch";

export { MailFold } from "../../chat/MailFold";
export { MessageMedia } from "../../chat/MessageMedia";
export { withoutMedia } from "../../chat/sentMedia";
export { AskAtEnd } from "../../line/ChatAsk";
/** A chat ends on its ask (`AskAtEnd`), so the feed's footer is always drawn. */
export const footerAlwaysDrawn: boolean = true;
/** Files sent alone stand as cards, side by side where two fit, the stack's right edge kept. */
export const fileCardsWrap = "flex-row flex-wrap justify-end gap-x-2";
/** A viewed picture's cell: the pictures a Cell looked at are a sheet filling the row. */
export { sheetCell } from "../../chat/kit";

/** A new message and its reply enter on the motion system's enter, in place of upstream's own. */
export const entering = (_upstream: unknown) => systemEntering();

/** The person's new message: flown from the composer when this phone sent it, else an enter. */
export const sent = (message: SentMessage, _upstream: unknown) =>
  sentEntering(message) ?? systemEntering();
