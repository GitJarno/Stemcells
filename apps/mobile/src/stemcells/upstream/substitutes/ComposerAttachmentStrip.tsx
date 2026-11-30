// Replaces `components/ComposerAttachmentStrip.tsx` (`substitutes.cjs`): a probe lies over the
// strip, and over each thumbnail the closed composer shows, for the send to fly each picture from
// its tile (`send/probes.ts`).
import { StyleSheet, View } from "react-native";

import * as Upstream from "../../../components/ComposerAttachmentStrip";
import { useTrayProbe } from "../../send/probes";

export * from "../../../components/ComposerAttachmentStrip";

/** Upstream's tile when the strip is given no size; where it draws its first, and its gap. */
const TILE = 72;
const STRIP_INSET = { x: 14, y: 8 };
const STRIP_GAP = 10;
const NO_INSET = { x: 0, y: 0 };

export function ComposerAttachmentStrip(props: Upstream.ComposerAttachmentStripProps) {
  const probe = useTrayProbe(
    props.attachments.map((attachment) => attachment.id),
    props.imageSize ?? TILE,
    STRIP_INSET,
    STRIP_GAP,
  );
  return (
    <>
      <Upstream.ComposerAttachmentStrip {...props} />
      <View ref={probe} collapsable={false} pointerEvents="none" style={StyleSheet.absoluteFill} />
    </>
  );
}

export function ComposerAttachmentThumbnail(
  props: Parameters<typeof Upstream.ComposerAttachmentThumbnail>[0],
) {
  const probe = useTrayProbe([props.attachment.id], props.size, NO_INSET, 0);
  return (
    <View>
      <Upstream.ComposerAttachmentThumbnail {...props} />
      <View ref={probe} collapsable={false} pointerEvents="none" style={StyleSheet.absoluteFill} />
    </View>
  );
}
