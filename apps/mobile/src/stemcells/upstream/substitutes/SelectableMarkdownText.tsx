// Replaces `native/SelectableMarkdownText.tsx` (`substitutes.cjs`): in a chat's words, another
// Cell's name is its pill (`chat/cellLinks.ts`) and a place in Settings one a tap opens
// (`chat/placeLinks.ts`), asked before the thread icon a feed adds; a message a send flies to
// tells its ghost where its words stand (`send/`). Words outside a chat are upstream's.
import * as Linking from "expo-linking";
import { type ReactNode, useLayoutEffect } from "react";
import { View } from "react-native";
import { useAnimatedRef } from "react-native-reanimated";

import type { SelectableMarkdownTextProps } from "../../../native/SelectableMarkdownText.types";
import { SelectableMarkdownText as UpstreamSelectableMarkdownText } from "../../../native/SelectableMarkdownText";
import { cellPill, cellsLinked, linkCells } from "../../chat/cellLinks";
import { useChatInView } from "../../chat/inView";
import { linkPlacesOnPhone, placePage, placePill } from "../../chat/placeLinks";
import { useCellStills } from "../../chat/useCellStills";
import { handInWords, useFlyingWords } from "../../send/targets";
import { useNamedCells } from "../cellNames";

export * from "../../../native/SelectableMarkdownText";

export function SelectableMarkdownText(props: SelectableMarkdownTextProps) {
  const flying = useFlyingWords(props.markdown);
  const words = <Words {...props} />;
  return flying === null ? (
    words
  ) : (
    <FlyingWords launchId={flying} look={props.textStyle}>
      {words}
    </FlyingWords>
  );
}

/** The words of a message a send is flying to: its ghost lands on them (`send/targets.ts`). */
function FlyingWords(props: {
  readonly launchId: number;
  readonly look: SelectableMarkdownTextProps["textStyle"];
  readonly children: ReactNode;
}) {
  const ref = useAnimatedRef<View>();
  const { launchId, look } = props;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Hands where these words stand to the send's flight as they mount.
  useLayoutEffect(() => {
    handInWords(launchId, ref, {
      fontSize: look.fontSize,
      lineHeight: look.lineHeight,
      fontFamily: look.fontFamily,
      color: look.color,
    });
  }, [launchId, ref, look]);
  return (
    <View ref={ref} collapsable={false}>
      {props.children}
    </View>
  );
}

function Words(props: SelectableMarkdownTextProps) {
  const chat = useChatInView();
  const names = useNamedCells(chat);
  const environmentId = chat?.environmentId ?? "";
  const named = linkCells(props.markdown, environmentId, names);
  const stills = useCellStills(environmentId, cellsLinked(named, environmentId, names));
  const markdown = chat === null ? props.markdown : linkPlacesOnPhone(named);
  if (markdown === props.markdown) return <UpstreamSelectableMarkdownText {...props} />;
  const accent = props.textStyle.mutedColor;
  return (
    <UpstreamSelectableMarkdownText
      {...props}
      markdown={markdown}
      linkCustomization={(href) =>
        cellPill(href, environmentId, names, stills) ??
        placePill(href, accent) ??
        props.linkCustomization?.(href)
      }
      onLinkPress={(href) => {
        const page = placePage(href);
        // Through the app's own link, so Settings opens as a `settings/…` link opens it.
        if (page !== undefined) void Linking.openURL(Linking.createURL(page));
        else props.onLinkPress?.(href);
      }}
    />
  );
}
