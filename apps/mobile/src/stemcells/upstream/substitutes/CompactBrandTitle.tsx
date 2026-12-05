// Replaces `components/CompactBrandTitle.tsx` (`substitutes.cjs`): Stemcells' wordmark where
// upstream draws the T3 logo beside "Code", as the web's sidebar does, with no release-stage badge
// and the machines' charge a face of the header's capsule (`home/scope.tsx`). The offset and the
// logo's height are upstream's; the opening's word lands on it (`opening/Landing.tsx`).
import { Platform, View } from "react-native";

import { brandTitleOffset } from "../../../components/CompactBrandTitle";
import { useAndroidControlSizing } from "../../../components/ui/useAndroidControlSizing";
import { APP_NAME } from "../../brand/name";
import { Wordmark } from "../../brand/Wordmark";
import { OpeningLanding } from "../../opening/Landing";

export { brandTitleOffset };

export function CompactBrandTitle(
  props: {
    readonly allowFontScaling?: boolean;
    readonly accessibilityLabel?: string;
    /** Fills the parent row, as upstream's does where it drops its badge for room. */
    readonly fit?: boolean;
  } = {},
) {
  const titleOffset = brandTitleOffset();
  const { scale } = useAndroidControlSizing();

  const title = (
    <View
      aria-level={1}
      accessibilityLabel={props.accessibilityLabel ?? `${APP_NAME}, Cells`}
      accessible
      role="heading"
      className="flex-row items-center gap-1.5"
      style={[
        { marginLeft: titleOffset },
        Platform.OS === "android" && { gap: 5.25 * scale },
        props.fit && { flexShrink: 0 },
      ]}
    >
      <OpeningLanding>
        <Wordmark height={Math.round(15 * scale)} />
      </OpeningLanding>
    </View>
  );

  return props.fit ? <View className="min-w-0 flex-1 flex-row items-center">{title}</View> : title;
}
