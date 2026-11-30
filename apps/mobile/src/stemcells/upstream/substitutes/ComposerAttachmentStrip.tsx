// Replaces `components/ComposerAttachmentStrip.tsx` (`substitutes.cjs`): a probe lies over the
// strip, for the send to fly each picture from its tile (`send/probes.ts`).
import { StyleSheet, View } from "react-native";

import * as Upstream from "../../../components/ComposerAttachmentStrip";
import { useTrayProbe } from "../../send/probes";

export * from "../../../components/ComposerAttachmentStrip";

/** Upstream's tile when the strip is given no size. */
const TILE = 72;

export function ComposerAttachmentStrip(props: Upstream.ComposerAttachmentStripProps) {
  const probe = useTrayProbe(
    props.attachments.map((attachment) => attachment.id),
    props.imageSize ?? TILE,
  );
  return (
    <>
      <Upstream.ComposerAttachmentStrip {...props} />
      <View ref={probe} collapsable={false} pointerEvents="none" style={StyleSheet.absoluteFill} />
    </>
  );
}
