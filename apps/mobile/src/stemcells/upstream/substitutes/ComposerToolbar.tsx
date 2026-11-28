// Replaces `components/ComposerToolbar.tsx` (`substitutes.cjs`): among a new chat's chips under its
// headline (`draft/Chip.tsx`), an inline control is drawn as a chip; everywhere else, upstream's.
import * as Upstream from "../../../components/ComposerToolbar";
import { Chip, useInChips } from "../../draft/Chip";

export * from "../../../components/ComposerToolbar";

export function ComposerInlineControl(props: Parameters<typeof Upstream.ComposerInlineControl>[0]) {
  if (!useInChips()) return <Upstream.ComposerInlineControl {...props} />;
  return (
    <Chip
      label={props.label}
      {...(props.icon ? { icon: props.icon } : {})}
      {...(props.renderIcon ? { renderIcon: props.renderIcon } : {})}
      suffix={props.suffix}
      {...(props.tone ? { tone: props.tone } : {})}
      disabled={props.disabled === true || props.static === true}
      {...(props.onPress ? { onPress: props.onPress } : {})}
      {...(props.accessibilityLabel ? { accessibilityLabel: props.accessibilityLabel } : {})}
      {...(props.accessibilityHint ? { accessibilityHint: props.accessibilityHint } : {})}
    />
  );
}
