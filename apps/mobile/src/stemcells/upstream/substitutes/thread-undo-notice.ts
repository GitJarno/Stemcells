// Replaces `features/home/thread-undo-notice.ts` (`substitutes.cjs`): T3's bottom slot never
// reads a Sleep's or a Snooze's undo, which act at once and lapse unseen, so the machine-load pill
// it draws while it has no notice stays through them (`ThreadUndoNotice.tsx`).
import { useThreadUndoNotice as useUpstreamNotice } from "../../../features/home/thread-undo-notice";

export * from "../../../features/home/thread-undo-notice";

export function useThreadUndoNotice(): ReturnType<typeof useUpstreamNotice> {
  const notice = useUpstreamNotice();
  return notice === null || notice.action === "Settled" || notice.action === "Snoozed"
    ? null
    : notice;
}
