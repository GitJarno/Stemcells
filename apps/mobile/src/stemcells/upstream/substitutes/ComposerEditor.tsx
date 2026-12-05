// Replaces `components/ComposerEditor.tsx` (`substitutes.cjs`): a probe lies over the editor, for
// the send to fly the typed words from where they stand, and the editor waits unseen while the
// words' ghost lies on it (`send/probes.ts`).
import { StyleSheet, View } from "react-native";

import * as Upstream from "../../../components/ComposerEditor";
import { useEditorProbe, useFieldHidden } from "../../send/probes";

export * from "../../../components/ComposerEditor";

export function ComposerEditor(props: Parameters<typeof Upstream.ComposerEditor>[0]) {
  const { ref: probe, onLayout } = useEditorProbe(
    props.draftKey ?? undefined,
    props.contentInsetVertical ?? 0,
    props.singleLineCentered ?? false,
    props.selection?.end ?? null,
  );
  const hidden = useFieldHidden(props.draftKey ?? undefined);
  return (
    <>
      <Upstream.ComposerEditor {...props} style={hidden ? [props.style, UNSEEN] : props.style} />
      <View
        ref={probe}
        onLayout={onLayout}
        collapsable={false}
        pointerEvents="none"
        style={StyleSheet.absoluteFill}
      />
    </>
  );
}

const UNSEEN = { opacity: 0 } as const;
