/**
 * A chat's picture in one box from its first frame (`stillBox.ts`). Upstream's `ChatMarkdownImage`
 * hands a standalone picture here where a reply or a tool row names its box (`seams/web.md`,
 * `ChatMarkdownMedia.tsx`). The box stays as it is while the URL comes and the picture loads; the
 * picture fades in inside it, and one the browser already holds shows at once.
 */
import { useGT } from "gt-react";
import { TriangleAlertIcon } from "lucide-react";
import {
  type ComponentProps,
  type CSSProperties,
  createContext,
  type KeyboardEvent,
  type MouseEvent,
  use,
  useState,
} from "react";

import {
  type ExpandedImagePreview,
  markdownImageGallery,
  markdownImageItems,
  type MediaActionSource,
} from "../upstream/stillImage";
import { MediaActions } from "../upstream/substitutes/MediaActions";
import { STILL_BOX, type StillBoxKind } from "./stillBox";

/** The box the pictures inside take: a reply's words set `frame`, a tool's row `tile`. */
export const StillBoxScope = createContext<StillBoxKind | null>(null);

/** The box a picture keeps here, or null where upstream sizes it: inline in words, or no scope. */
export function useStillBox(standalone: boolean): StillBoxKind | null {
  const kind = use(StillBoxScope);
  return standalone ? kind : null;
}

const BOX: Record<StillBoxKind, CSSProperties> = {
  frame: {
    width: "100%",
    maxWidth: STILL_BOX.frame.maxWidth,
    aspectRatio: STILL_BOX.frame.aspectRatio,
  },
  tile: { width: STILL_BOX.tile.size, maxWidth: "100%", aspectRatio: 1 },
};

const HOLDS: CSSProperties = {
  display: "inline-block",
  position: "relative",
  overflow: "hidden",
  verticalAlign: "top",
};

const FILLS: CSSProperties = { position: "absolute", inset: 0, width: "100%", height: "100%" };

const FIT: Record<StillBoxKind, CSSProperties["objectFit"]> = {
  frame: "scale-down",
  tile: "cover",
};

const FADE_IN = "opacity var(--sc-motion-fade-duration) var(--sc-motion-fade-easing)";

export function StillImage(props: {
  readonly box: StillBoxKind;
  readonly src: string | null;
  readonly sourceFailed?: boolean | undefined;
  readonly unavailableDetail?: string | undefined;
  readonly alt: string;
  readonly copyMarkdown: string | undefined;
  readonly imageProps?:
    | Omit<ComponentProps<"img">, "src" | "alt" | "className" | "style">
    | undefined;
  readonly actionsSource: MediaActionSource;
  readonly originalUrl?: string | undefined;
  readonly onImageExpand?: ((preview: ExpandedImagePreview) => void) | undefined;
}) {
  const gt = useGT();
  // `fade` is whether it arrived after the box was drawn; a later URL for it keeps it on screen.
  const [shown, setShown] = useState<{ readonly src: string; readonly fade: boolean } | null>(null);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const src = props.src ?? shown?.src ?? null;
  const failed = props.sourceFailed === true || (src !== null && failedSrc === src);
  const show = (at: string, fade: boolean) =>
    setShown((current) =>
      current === null ? { src: at, fade } : current.src === at ? current : { ...current, src: at },
    );
  const register = (image: HTMLImageElement | null) => {
    if (image === null || src === null) return;
    markdownImageItems.set(image, {
      src,
      name: props.alt.trim() || "image",
      actionsSource: props.actionsSource,
      ...(props.originalUrl ? { originalUrl: props.originalUrl } : {}),
    });
    if (image.complete && image.naturalWidth > 0) show(src, false);
  };
  const expand = (event: MouseEvent<HTMLElement> | KeyboardEvent<HTMLElement>) => {
    if (event.currentTarget.closest("a")) return;
    event.preventDefault();
    event.stopPropagation();
    const item = markdownImageItems.get(event.currentTarget);
    if (item) props.onImageExpand?.(markdownImageGallery(event.currentTarget, item));
  };
  const name = props.alt.trim();
  const expandable = props.onImageExpand
    ? {
        role: "button" as const,
        tabIndex: 0,
        "aria-label": name ? gt`Preview ${{ name }}` : gt`Preview image`,
        onClick: expand,
        onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
          if (event.key === "Enter" || event.key === " ") expand(event);
        },
      }
    : {};

  return (
    <MediaActions source={props.actionsSource}>
      <span
        id={props.imageProps?.id}
        data-markdown-copy={props.copyMarkdown}
        data-still-box={props.box}
        className="rounded-lg border border-border/40 bg-muted/60"
        style={{ ...HOLDS, ...BOX[props.box] }}
        {...(failed
          ? { role: "alert" as const }
          : shown === null
            ? { role: "status" as const, "aria-label": gt`Loading image` }
            : {})}
      >
        {failed ? (
          <span
            data-thread-find-ignore
            className="flex size-full items-center justify-center gap-1.5 p-2 text-center text-xs text-muted-foreground"
          >
            <TriangleAlertIcon
              aria-hidden={!name}
              aria-label={name || undefined}
              role={name ? "img" : undefined}
              className="size-3.5 shrink-0"
            />
            {[gt`Image unavailable`, props.unavailableDetail].filter(Boolean).join(" · ")}
          </span>
        ) : src !== null ? (
          <img
            {...props.imageProps}
            id={undefined}
            ref={register}
            src={src}
            alt={props.alt}
            decoding="async"
            loading="lazy"
            className={props.onImageExpand ? "cursor-zoom-in" : undefined}
            style={{
              ...FILLS,
              objectFit: FIT[props.box],
              opacity: shown === null ? 0 : 1,
              ...(shown?.fade ? { transition: FADE_IN } : {}),
            }}
            {...expandable}
            onLoad={() => {
              show(src, true);
              setFailedSrc(null);
            }}
            onError={() => setFailedSrc(src)}
          />
        ) : null}
      </span>
    </MediaActions>
  );
}
