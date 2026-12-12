// Replaces `features/threads/ThreadComposer.tsx` (`substitutes.cjs`): the feed blurs under the
// composer (`edge/Veil.ios.tsx`), which wears the Flying light, reads Aski's instance as the
// driver's own, answers its chat's ask in words, sends through Aski's compiler in its chat
// (`aski/plan/`, `aski/carried.ts`), and flies a send to its message (`send/`).
import { useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useResolveClassNames } from "uniwind";

import * as Upstream from "../../../features/threads/ThreadComposer";
import { carriedTo, carry } from "../../aski/carried";
import { CarriedPill } from "../../aski/CarriedPill";
import { clearDictated } from "../../aski/plan/dictated";
import { DictationMark } from "../../aski/plan/DictationMark";
import { PlanTray } from "../../aski/plan/PlanTray";
import { planDoor } from "../../aski/plan/run";
import { sendThroughPlan } from "../../aski/plan/send";
import { useIsAskiChat } from "../../aski/useAskiChat";
import { useRailBleed } from "../../edge/useRailBleed";
import { Veil } from "../../edge/Veil";
import { ComposerFlight } from "../../glow/ComposerLight";
import { launchFromComposer } from "../../send/capture";
import { cancelPin, expectPin } from "../../send/pin";
import { useChatAsk } from "../../line/ChatAsk";
import { attachCell } from "../askiTurn";
import { cellSelection } from "../cellInstance";
import { useAppearancePreferences, useComposerTextRole } from "../sendFlight";

export * from "../../../features/threads/ThreadComposer";

/** Above the composer's box, a short reach, mostly clear, into what stacks on it. */
const OVER = 24;

/** The flight lands with the message it carried, or goes back when none was sent. */
async function landedOrCancelled<T>(
  launched: { readonly cancel: () => void },
  send: () => Promise<T | null>,
): Promise<T | null> {
  let sent: T | null = null;
  try {
    sent = await send();
    return sent;
  } finally {
    if (sent === null) launched.cancel();
  }
}

/** Sends with a carried Cell attached: it leaves again unless the message went, else is spent. */
async function withCellAttached<T>(
  send: () => Promise<T | null>,
  attach: () => (() => void) | null,
  spend: () => void,
): Promise<T | null> {
  const detach = attach();
  let sent: T | null = null;
  try {
    sent = await send();
    return sent;
  } finally {
    if (sent === null) detach?.();
    else if (detach !== null) spend();
  }
}
/** From there, fading in to whole by about the middle of the composer's field. */
const FADE = 48;

export const ThreadComposer: typeof Upstream.ThreadComposer = (props) => {
  const insets = useSafeAreaInsets();
  const sides = useRailBleed();
  const ground = useResolveClassNames("bg-screen").backgroundColor;
  const thread = props.selectedThread;
  const askis = useIsAskiChat(thread.id, thread.environmentId);
  const modelSelection = askis
    ? thread.modelSelection
    : cellSelection(props.serverConfig, thread.modelSelection);
  const asked = useChatAsk(
    props.isDraft ? null : props.environmentId,
    thread.id,
    props.activeThreadBusy,
  );
  // Aski's own chat: a message that sets something up is read by the compiler as it goes.
  const plans = askis && !props.isDraft;
  const chat = {
    environmentId: props.environmentId,
    threadId: thread.id,
    draftKey: props.draftKey,
  };
  const reduced = useReducedMotion();
  const type = useComposerTextRole();
  const fontFamily = useAppearancePreferences().fontFamilies.regular;
  const draftKey = props.draftKey ?? `${props.environmentId}:${thread.id}`;
  const fly = () =>
    reduced
      ? null
      : launchFromComposer({
          threadKey: `${props.environmentId}:${thread.id}`,
          draftKey,
          opensChat: props.isDraft === true,
          look: { fontSize: type.fontSize, lineHeight: type.lineHeight, fontFamily },
        });
  const sendMessage: typeof props.onSendMessage = !plans
    ? props.onSendMessage
    : async (followUp, stillSendable) => {
        // Read before the chip joins: the compiler reads the person's words alone.
        const door = planDoor(chat);
        // A message that answers an approval or edits a queued one is that, and no plan.
        const itsOwn = !props.redirectsApproval && !props.queuedEdit;
        const from = itsOwn ? carriedTo(chat) : null;
        const sent = await sendThroughPlan({
          ...door,
          able: door.able && itsOwn,
          send: () =>
            withCellAttached(
              () => props.onSendMessage(followUp, stillSendable),
              () => (from === null ? null : attachCell(door.key, from)),
              () => carry(chat, null),
            ),
        });
        if (sent !== null) clearDictated(door.key);
        return sent;
      };
  const onSendMessage: typeof props.onSendMessage = async (followUp, stillSendable) => {
    // Flown or not, the message this brings stands at the top of its chat (`send/pin.ts`).
    const threadKey = `${props.environmentId}:${thread.id}`;
    const send = expectPin(threadKey);
    const launched = fly();
    // The ghost stands on the words before the send clears them (a frame or so).
    await launched?.ready;
    const undone = {
      cancel: () => {
        launched?.cancel();
        cancelPin(threadKey, send);
      },
    };
    return landedOrCancelled(undone, () => sendMessage(followUp, stillSendable));
  };
  const onChangeDraftMessage: typeof props.onChangeDraftMessage = !plans
    ? props.onChangeDraftMessage
    : (value) => {
        if (value.length === 0) clearDictated(planDoor(chat).key);
        props.onChangeDraftMessage(value);
      };
  return (
    <>
      <Veil
        edge="bottom"
        color={ground}
        fade={FADE}
        over={OVER}
        beyond={insets.bottom}
        sides={sides}
      />
      {plans ? (
        <>
          <DictationMark />
          <CarriedPill
            environmentId={props.environmentId}
            threadId={thread.id}
            maxWidth={props.contentMaxWidth}
          />
          <PlanTray
            environmentId={props.environmentId}
            threadId={thread.id}
            maxWidth={props.contentMaxWidth}
          />
        </>
      ) : null}
      <ComposerFlight value={{ thread: props.selectedThread, busy: props.activeThreadBusy }}>
        <Upstream.ThreadComposer
          {...props}
          onSendMessage={onSendMessage}
          onChangeDraftMessage={onChangeDraftMessage}
          selectedThread={
            modelSelection === thread.modelSelection ? thread : { ...thread, modelSelection }
          }
          // An approval's own words stand: it is upstream's to answer.
          placeholder={
            asked !== null && props.canOperateThread && !props.redirectsApproval
              ? "Or answer in words"
              : props.placeholder
          }
        />
      </ComposerFlight>
    </>
  );
};
