// Replaces `native/SelectableMarkdownText.tsx` (`substitutes.cjs`): in a chat's words, another
// Cell's name is its pill (`chat/cellLinks.ts`) and a place in Settings one a tap opens
// (`chat/placeLinks.ts`), asked before the thread icon a feed adds; a message a send flies to
// tells its ghost where its words stand (`send/`). Words outside a chat are upstream's.
import * as Linking from "expo-linking";
import { memo, type ReactNode, useCallback, useLayoutEffect, useMemo } from "react";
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
  const words = <MemoWords {...props} />;
  return flying === null ? (
    words
  ) : (
    <FlyingWords launchId={flying} look={props.textStyle}>
      {words}
    </FlyingWords>
  );
}

const MemoWords = memo(Words);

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
  const hasChat = chat !== null;
  const { named, markdown } = useMemo(() => {
    const withCells =
      names.size === 0 ? props.markdown : linkCells(props.markdown, environmentId, names);
    const withPlaces = hasChat ? linkPlacesOnPhone(withCells) : withCells;
    return { named: withCells, markdown: withPlaces };
  }, [props.markdown, environmentId, names, hasChat]);
  // Fast path: messages with no Cell or Settings pills skip `useCellStills` subscriptions entirely.
  if (markdown === props.markdown) return <UpstreamSelectableMarkdownText {...props} />;
  return (
    <LinkedWords
      props={props}
      environmentId={environmentId}
      names={names}
      named={named}
      markdown={markdown}
    />
  );
}

function LinkedWords(input: {
  readonly props: SelectableMarkdownTextProps;
  readonly environmentId: string;
  readonly names: ReadonlyMap<string, string>;
  readonly named: string;
  readonly markdown: string;
}) {
  const { props, environmentId, names, named, markdown } = input;
  const linked = useMemo(
    () => cellsLinked(named, environmentId, names),
    [named, environmentId, names],
  );
  const stills = useCellStills(environmentId, linked);
  const accent = props.textStyle.mutedColor;
  const ownLinkCustomization = props.linkCustomization;
  const ownOnLinkPress = props.onLinkPress;
  const linkCustomization = useCallback(
    (href: string) =>
      cellPill(href, environmentId, names, stills) ??
      placePill(href, accent) ??
      ownLinkCustomization?.(href),
    [environmentId, names, stills, accent, ownLinkCustomization],
  );
  const onLinkPress = useCallback(
    (href: string) => {
      const page = placePage(href);
      // Through the app's own link, so Settings opens as a `settings/…` link opens it.
      if (page !== undefined) void Linking.openURL(Linking.createURL(page));
      else ownOnLinkPress?.(href);
    },
    [ownOnLinkPress],
  );
  return (
    <UpstreamSelectableMarkdownText
      {...props}
      markdown={markdown}
      linkCustomization={linkCustomization}
      onLinkPress={onLinkPress}
    />
  );
}
