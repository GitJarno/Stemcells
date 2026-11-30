/**
 * Replaces `components/ChatMarkdown.tsx` (`plugin.ts`): a reply draws Aski's setting links as
 * switches, places in Settings as links, other Cells as tokens, closed `chart` and `setting`
 * fences as a chart and a card, a settled reply's close-out as a card, and its pictures in one
 * still frame (`media/StillImage.tsx`). A view drawing its own context links keeps its words.
 */
import { type ComponentProps, memo, type ReactNode, use } from "react";

import { linkPlaces } from "../../../../../../stemcells/settings/places.ts";
import UpstreamChatMarkdown from "../../../components/ChatMarkdown";
import { renderContextLink, type ContextLink } from "../../aski/settingLinks";
import { CloseOutCard, LatestShown } from "../../closeOut/CloseOutCard";
import { cardOf, ReplyInView } from "../../closeOut/reply";
import { CellToken } from "../../peers/CellToken";
import { CELL_LINK_KIND, linkCellNames } from "../../peers/mentions";
import { closedFences, FencesInView } from "../../fences/closedFences";
import { PLACE_LINK_KIND, PlaceLink, placeHref } from "../../settings/PlaceLink";
import { StillBoxScope } from "../../media/StillImage";
import { useNamedCells } from "../cellNames";

export * from "../../../components/ChatMarkdown";

const draw = (link: ContextLink, environmentId?: string): ReactNode =>
  link.kind === PLACE_LINK_KIND ? (
    <PlaceLink placeKey={link.contextId} label={link.label} environmentId={environmentId} />
  ) : (
    renderContextLink(link)
  );

const drawAnywhere = (link: ContextLink) => draw(link);

// One renderer per server, so upstream's memoised markdown keeps it from render to render.
const renderers = new Map<string, (link: ContextLink) => ReactNode>();
function rendererIn(environmentId: string | undefined): (link: ContextLink) => ReactNode {
  if (environmentId === undefined) return drawAnywhere;
  let render = renderers.get(environmentId);
  if (render === undefined) {
    render = (link) =>
      link.kind === CELL_LINK_KIND ? (
        <CellToken environmentId={environmentId} threadId={link.contextId} label={link.label} />
      ) : (
        draw(link, environmentId)
      );
    renderers.set(environmentId, render);
  }
  return render;
}

type Props = ComponentProps<typeof UpstreamChatMarkdown>;

const NO_FENCES: ReadonlySet<string> = new Set();

const Words = memo(function Words(props: Props) {
  const own = props.renderContextReference;
  const ref = own === undefined ? props.threadRef : undefined;
  const named = useNamedCells(ref);
  const withCells = linkCellNames(props.text, named.names);
  const text = own === undefined ? linkPlaces(withCells, placeHref) : withCells;
  const words = (
    <UpstreamChatMarkdown
      {...props}
      text={text}
      renderContextReference={own ?? rendererIn(ref?.environmentId)}
    />
  );
  const closed = own === undefined && props.inline !== true ? closedFences(text) : NO_FENCES;
  if (closed.size === 0) return words;
  return (
    <FencesInView value={{ closed, environmentId: props.threadRef?.environmentId }}>
      {words}
    </FencesInView>
  );
});

/** A fact's link under a close-out, opened as any link in the reply is. */
function FactLink(props: { chat: Props["threadRef"]; text: string; href: string }) {
  return (
    <Words
      inline
      text={`[${props.text}](${props.href})`}
      cwd={undefined}
      threadRef={props.chat}
      parseRawHtml={false}
    />
  );
}

function ChatMarkdown(props: Props) {
  return (
    <StillBoxScope value="frame">
      <Reply {...props} />
    </StillBoxScope>
  );
}

function Reply(props: Props) {
  const reply = use(ReplyInView);
  const closeOut =
    props.inline === true || props.renderContextReference !== undefined
      ? null
      : cardOf(reply, props.text, props.isStreaming === true);
  if (reply === null || closeOut === null) return <Words {...props} />;
  const chat = props.threadRef;
  // The card's own words are no reply: they never read as a close-out again.
  return (
    <ReplyInView value={null}>
      {closeOut.before === "" ? null : <Words {...props} text={closeOut.before} />}
      <CloseOutCard
        closeOut={closeOut}
        words={closeOut.lines.map((line, index) => (
          // oxlint-disable-next-line react/no-array-index-key -- A settled reply's lines, in order.
          <Words key={index} {...props} text={line.text} lineBreaks={false} />
        ))}
        foot={
          chat !== undefined && reply.last ? (
            <LatestShown reply={reply} chat={chat} Link={FactLink} />
          ) : null
        }
      />
      {closeOut.after === "" ? null : <Words {...props} text={closeOut.after} />}
    </ReplyInView>
  );
}

export default memo(ChatMarkdown);
