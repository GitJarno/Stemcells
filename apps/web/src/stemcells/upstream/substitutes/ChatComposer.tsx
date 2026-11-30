// Replaces `components/chat/ChatComposer.tsx` (`plugin.ts`); upstream's composer and send stay.
// Setup words go unsent; a send that starts several waits past the most for ⌘↵, read out in
// the model picker's place (`stemcells/words`). Only Aski's chat offers Aski's instance; a
// windowless pane drops shortcuts; `/login` opens the sign-in card; a send flies (`send/flight.ts`).
import { memo, type ReactNode, useState } from "react";

import {
  ChatComposer as UpstreamChatComposer,
  type ChatComposerProps,
} from "../../../components/chat/ChatComposer";
import { sendFlight } from "../../send/flight";
import { type ShownReadout, WordsReadoutShown, WordsReadoutSlot } from "../../words/readoutSlot";
import { oneSendAtATime, sendSlots, WordsSendSlot } from "../../words/send";
import { useComposerInstances } from "../cellInstance";
import { useLoginPanel, withLoginCommand } from "../login";
import { WindowInputGate } from "../windowInput";

export * from "../../../components/chat/ChatComposer";

export const ChatComposer = memo(function ChatComposer(props: ChatComposerProps) {
  const [slots] = useState(sendSlots);
  const instances = useComposerInstances(props);
  const login = useLoginPanel({
    environmentId: props.environmentId,
    target: props.composerDraftTarget,
    threadSelection: instances.activeThreadModelSelection,
    providers: instances.providerStatuses,
    settings: props.settings,
    selectModel: props.onProviderModelSelect,
  });
  // A send waiting for the draft to show what a last word set, or for Aski's
  // plan, takes no other; one whose wait fails sends nothing and lets go.
  const [queue] = useState(oneSendAtATime);
  const { onSend } = props;
  const send: ChatComposerProps["onSend"] = (event, dispatchMode, submissionIntent) => {
    if (queue.waiting() || login.tryOpen()) return;
    const sending = slots.ask(submissionIntent);
    if (sending?.hold) return;
    queue.send(sending?.ready ?? null, () => {
      const settle = sending?.edit() ?? null;
      if (settle === false) return;
      sendFlight(event && "target" in event ? (event.target as EventTarget | null) : null);
      // Upstream's send is async though its type says void: settle when it does.
      const sent: unknown = onSend(
        event,
        dispatchMode,
        sending?.foreground ? "foreground" : submissionIntent,
      );
      settle?.(sent);
    });
  };
  return (
    <WordsSendSlot value={slots.register}>
      <ReadoutSlot>
        <WindowInputGate>
          <UpstreamChatComposer
            {...props}
            {...instances}
            providerStatuses={withLoginCommand(instances.providerStatuses)}
            bannerItems={
              login.banner === null ? props.bannerItems : [...props.bannerItems, login.banner]
            }
            onSend={send}
          />
        </WindowInputGate>
      </ReadoutSlot>
    </WordsSendSlot>
  );
});

/** Holds the readout the words show, so a new one renders the picker's place, not the composer. */
function ReadoutSlot(props: { readonly children: ReactNode }) {
  const [readout, setReadout] = useState<ShownReadout | null>(null);
  return (
    <WordsReadoutSlot value={setReadout}>
      <WordsReadoutShown value={readout}>{props.children}</WordsReadoutShown>
    </WordsReadoutSlot>
  );
}
