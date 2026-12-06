// A user message's pictures and videos: one set of equal squares above its bubble, as many to a
// row as its width holds (`mediaSet`, the Mac's rule too), the same tiles from Send to sent. A
// picture shows this phone's own file until the server's has loaded, a video its first frame;
// a video plays full screen in the player the feed's video links open.

import { Image } from "expo-image";
import { type ReactNode, use, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import {
  Dimensions,
  type LayoutChangeEvent,
  Platform,
  Pressable,
  View,
  type ViewInstance,
} from "react-native";
import { useAnimatedRef } from "react-native-reanimated";
import { useResolveClassNames } from "uniwind";

import { attachmentLabeller } from "../upstream/attachments";
import {
  AppActivityIndicator,
  assetImageSource,
  attachmentVideoPreviewSource,
  type ChatAttachment,
  composerImageGallery,
  type DraftComposerAttachment,
  type EnvironmentId,
  type FilePreviewItem,
  type FilePreviewSource,
  filePreviewSourceIdentifier,
  MediaActionsMenu,
  PresentationSource,
  SymbolView,
  ThreadMediaRetainContext,
  ThreadMediaVisibleContext,
  useAssetUrl,
  useFilePreviewGallery,
  useMediaActions,
  useRefreshAssetUrl,
  type VideoPreviewSource,
  VideoPreviewModal,
  VideoThumbnailImage,
} from "../upstream/messageImages";
import { handInPicture, useFlyingPictures } from "../send/targets";
import { mediaSet } from "./kit";
import { rememberSentMedia, type SentMedia, sentMedia } from "./sentMedia";

const TILE = "overflow-hidden rounded-[14px] bg-user-bubble-foreground/15";

// Last measured media-row width per rounded window width, so newly sent media mounts at its final
// square size on frame 0 instead of popping from 0 to 192–392 pt a frame later.
const lastWidthByScreen = new Map<number, number>();
const screenWidthBucket = () => Math.round(Dimensions.get("window").width);

export function MessageMedia(props: {
  readonly environmentId: EnvironmentId;
  /** The same from Send to the sent message, whose attachments delivery gives new ids. */
  readonly messageId: string;
  readonly attachments: ReadonlyArray<ChatAttachment>;
  readonly pending: ReadonlyArray<DraftComposerAttachment> | undefined;
  readonly onPressPreview: (source: FilePreviewSource) => void;
}) {
  const { environmentId, messageId } = props;
  const media = sentMedia(environmentId, messageId, props.attachments, props.pending ?? []);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Keep what this phone had of each uploaded picture and video in the session's store, where its sent message finds it.
  useEffect(
    () => rememberSentMedia(environmentId, messageId, media),
    [environmentId, messageId, media],
  );
  if (media.length === 0) return null;
  return <MediaSet {...props} media={media} />;
}

function MediaSet(props: {
  readonly environmentId: EnvironmentId;
  readonly attachments: ReadonlyArray<ChatAttachment>;
  readonly pending: ReadonlyArray<DraftComposerAttachment> | undefined;
  readonly media: ReadonlyArray<SentMedia>;
  readonly onPressPreview: (source: FilePreviewSource) => void;
}) {
  const { environmentId, media } = props;
  const flying = useFlyingPictures((props.pending ?? []).map((attachment) => attachment.id));
  const row = useRef<ViewInstance>(null);
  const [width, setWidth] = useState(() => lastWidthByScreen.get(screenWidthBucket()) ?? 0);
  // The set's height comes from its width, so its first frame is measured synchronously before it
  // paints: a set drawn at 0 pops the row by 192–392 pt under the feed's follow and send flight.
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Reads the width the message's column gives the set synchronously before first paint.
  useLayoutEffect(() => {
    const node = row.current;
    if (node === null) return;
    const apply = (measured: number) => {
      if (measured <= 0) return;
      lastWidthByScreen.set(screenWidthBucket(), measured);
      setWidth((current) => (Math.abs(current - measured) > 0.5 ? measured : current));
    };
    const rectWidth = node.getBoundingClientRect?.().width;
    if (typeof rectWidth === "number" && rectWidth > 0) {
      apply(rectWidth);
      return;
    }
    node.measure?.((_x, _y, measured) => apply(measured));
  }, []);
  const onLayout = (event: LayoutChangeEvent) => {
    const measured = event.nativeEvent.layout.width;
    if (measured <= 0) return;
    lastWidthByScreen.set(screenWidthBucket(), measured);
    setWidth((current) => (Math.abs(current - measured) > 0.5 ? measured : current));
  };
  const { cell } = mediaSet(width, media.length);
  const labelOf = attachmentLabeller(
    props.attachments.length > 0 ? props.attachments : (props.pending ?? []),
  );
  const pictures = media.filter((item) => item.kind === "picture").map((item) => item.key);
  return (
    <View
      ref={row}
      onLayout={onLayout}
      className="flex-row flex-wrap justify-end"
      style={{ gap: 8 }}
    >
      {media.map((item) => {
        const label = labelOf(item);
        if (item.kind === "video") {
          return (
            <SentVideoTile
              key={item.key}
              environmentId={environmentId}
              item={item}
              label={label}
              size={cell}
            />
          );
        }
        const tile = (
          <SentImageTile
            key={item.key}
            environmentId={environmentId}
            image={item}
            label={label}
            size={cell}
            onPressPreview={props.onPressPreview}
          />
        );
        const index = pictures.indexOf(item.key);
        return flying === null ? (
          tile
        ) : (
          <FlyingTile key={item.key} launchId={flying} index={index}>
            {tile}
          </FlyingTile>
        );
      })}
    </View>
  );
}

/** A picture a send is flying to: its ghost from the tray lands here (`send/targets.ts`). */
function FlyingTile(props: {
  readonly launchId: number;
  readonly index: number;
  readonly children: ReactNode;
}) {
  const ref = useAnimatedRef<View>();
  const { launchId, index } = props;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Hands where this picture stands to the send's flight as it mounts.
  useLayoutEffect(() => handInPicture(launchId, index, ref), [launchId, index, ref]);
  return (
    <View ref={ref} collapsable={false}>
      {props.children}
    </View>
  );
}

function attachmentResource(item: SentMedia) {
  return item.attachmentId === null
    ? null
    : {
        _tag: "attachment" as const,
        attachmentId: item.attachmentId,
        fileName: item.name,
        mimeType: item.mimeType,
      };
}

function SentImageTile(props: {
  readonly environmentId: EnvironmentId;
  readonly image: SentMedia;
  readonly label: string;
  readonly size: number;
  readonly onPressPreview: (source: FilePreviewSource) => void;
}) {
  const { environmentId, image } = props;
  const withGallery = useFilePreviewGallery();
  const tileIdentifier = useId();
  const resource = attachmentResource(image);
  const uri = useAssetUrl(environmentId, resource);
  const refreshAssetUrl = useRefreshAssetUrl(environmentId, resource);
  const retriedImage = useRef(false);
  const tileClass = useResolveClassNames(TILE);
  const box = { width: props.size, height: props.size };

  if (uri === null && image.localUri === null) {
    return (
      <View className={`${TILE} items-center justify-center`} style={box}>
        <AppActivityIndicator />
      </View>
    );
  }

  const [draft] = image.draft === null ? [] : composerImageGallery([image.draft]);
  const viewed: FilePreviewItem | undefined =
    resource === null
      ? draft
      : {
          kind: "image",
          environmentId,
          resource,
          name: image.name,
          actionsSource: { name: image.name, mimeType: image.mimeType, environmentId, resource },
        };
  // Named as the viewer names its pages, so a picture paged to from another closes into this tile.
  const sourceIdentifier = viewed ? filePreviewSourceIdentifier(viewed) : tileIdentifier;

  return (
    <PresentationSource identifier={sourceIdentifier}>
      <Pressable
        accessibilityRole="imagebutton"
        accessibilityLabel={`Open ${props.label}`}
        disabled={viewed === undefined}
        onPress={() => viewed && props.onPressPreview(withGallery({ ...viewed, sourceIdentifier }))}
      >
        <Image
          source={
            uri === null || resource === null
              ? null
              : assetImageSource(environmentId, resource, uri)
          }
          placeholder={image.localUri === null ? null : { uri: image.localUri }}
          placeholderContentFit="cover"
          cachePolicy="memory-disk"
          style={[tileClass, box]}
          contentFit="cover"
          onLoad={() => {
            retriedImage.current = false;
          }}
          onError={() => {
            if (retriedImage.current) return;
            retriedImage.current = true;
            void refreshAssetUrl();
          }}
        />
      </Pressable>
    </PresentationSource>
  );
}

function SentVideoTile(props: {
  readonly environmentId: EnvironmentId;
  readonly item: SentMedia;
  readonly label: string;
  readonly size: number;
}) {
  const { environmentId, item } = props;
  const sourceIdentifier = useId();
  const visible = use(ThreadMediaVisibleContext);
  const retainRow = use(ThreadMediaRetainContext);
  const resource = attachmentResource(item);
  const uri = useAssetUrl(environmentId, resource);
  const local = item.draft !== null && item.draft.type === "file" ? item.draft : null;
  const uploaded =
    item.attachmentId === null
      ? null
      : attachmentVideoPreviewSource(
          environmentId,
          {
            type: "file",
            id: item.attachmentId,
            name: item.name,
            mimeType: item.mimeType,
            sizeBytes: item.sizeBytes,
          },
          sourceIdentifier,
        );
  // This phone's own file plays at once and offline; the server's copy once it's all there is.
  const playable: VideoPreviewSource | null =
    local !== null ? { type: "local", attachment: local, sourceIdentifier } : uploaded;
  const mediaActions = useMediaActions(uploaded?.actionsSource);
  const [playing, setPlaying] = useState(false);
  // The native player closes with its view, so the row stays out of the feed's recycling.
  const play = () => {
    if (playable === null) return;
    retainRow(true);
    setPlaying(true);
  };
  const close = () => {
    retainRow(false);
    setPlaying(false);
  };

  // The hold menu's wrapper hides the press from VoiceOver on iOS, so the tile speaks for it.
  const spoken = {
    accessibilityRole: "button" as const,
    accessibilityLabel: `Play ${props.label}`,
    accessibilityHint:
      mediaActions.actions.length > 0 ? "Touch and hold for media actions" : undefined,
    accessibilityState: { disabled: playable === null },
    accessibilityActions: mediaActions.actions.map(({ id, title }) => ({ name: id, label: title })),
    onAccessibilityAction: ({ nativeEvent }: { nativeEvent: { actionName: string } }) =>
      mediaActions.actions.find(({ id }) => id === nativeEvent.actionName)?.run(),
  };

  return (
    <>
      <PresentationSource
        identifier={sourceIdentifier}
        accessible={Platform.OS === "ios"}
        onAccessibilityTap={play}
        {...spoken}
      >
        <MediaActionsMenu media={mediaActions}>
          <Pressable
            {...spoken}
            disabled={playable === null}
            onPress={play}
            className={`${TILE} items-center justify-center bg-black`}
            style={{ width: props.size, height: props.size }}
          >
            <VideoThumbnailImage
              cacheKey={item.posterKey}
              source={visible ? (local ?? uri) : null}
              contentFit="cover"
            />
            <View className="size-10 items-center justify-center rounded-full bg-black/50">
              <SymbolView name="play" size={20} tintColor="#ffffff" type="monochrome" />
            </View>
          </Pressable>
        </MediaActionsMenu>
      </PresentationSource>
      {playing && playable !== null ? (
        <VideoPreviewModal source={playable} onRequestClose={close} />
      ) : null}
    </>
  );
}
