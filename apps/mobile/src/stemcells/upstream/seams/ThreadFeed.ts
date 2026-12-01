// Everything of ours `features/threads/ThreadFeed.tsx` draws, through its one import on its
// first line (`stemcells/seams.md`, One import per hot file).
import { entering as systemEntering } from "../../home/listMotion";
import { sentEntering } from "../../send/entering";
import type { SentMessage } from "../../send/launch";

export { MailFold } from "../../chat/MailFold";
export { MessageImages } from "../../chat/MessageImages";
export { withoutPictures } from "../../chat/sentImages";
export { withAskAtEnd } from "../../line/ChatAsk";
/** A viewed picture's cell: the pictures a Cell looked at are a sheet filling the row. */
export { sheetCell } from "../../chat/kit";

/** A new message and its reply enter on the motion system's enter, in place of upstream's own. */
export const entering = (_upstream: unknown) => systemEntering();

/** The person's new message: flown from the composer when this phone sent it, else an enter. */
export const sent = (message: SentMessage, _upstream: unknown) =>
  sentEntering(message) ?? systemEntering();
