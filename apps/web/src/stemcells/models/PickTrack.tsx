// An agent's track in the pick. Its families share it in equal segments while every name fits
// whole; past that it scrolls sideways, each name at its own width, out to the popup's edge so it
// reads as more that way, the lit one scrolled into view on open. A search's hits wrap instead.
import { type ReactNode, useEffectEvent, useLayoutEffect, useRef, useState } from "react";

import { observeResize } from "../upstream/modelPick";
import { cn } from "../upstream/ui";

/** A segment's classes for each way the track lays its segments out. */
export const SEGMENT_WIDTH = "flex-1 group-data-[scroll]/track:flex-none";

export function PickTrack(props: { readonly wrap: boolean; readonly children: ReactNode }) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [scroll, setScroll] = useState(false);
  const { wrap } = props;

  const measure = useEffectEvent(() => {
    const scroller = scrollerRef.current;
    const track = scroller?.firstElementChild;
    if (wrap || !scroller || !(track instanceof HTMLElement)) return;
    const segments = [...track.querySelectorAll<HTMLElement>("[data-pick-model]")];
    if (segments.length === 0) return;
    const widest = Math.max(...segments.map(naturalWidth));
    const outer = getComputedStyle(scroller);
    const inner = getComputedStyle(track);
    const room =
      scroller.clientWidth -
      px(outer.paddingLeft) -
      px(outer.paddingRight) -
      px(inner.paddingLeft) -
      px(inner.paddingRight) -
      px(inner.columnGap) * (segments.length - 1);
    setScroll(widest > room / segments.length + 0.5);
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- measures the names against the track again whenever the popup resizes it
  useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    return scroller ? observeResize(scroller, () => measure()) : undefined;
  }, []);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- measures the names' laid-out widths before paint after each render, as they may have changed
  useLayoutEffect(() => measure());

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- brings the lit name into view once the track first scrolls
  useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    const lit = scroller?.querySelector<HTMLElement>('[data-pick-model][aria-pressed="true"]');
    if (!scroll || !scroller || !lit) return;
    scroller.scrollLeft = lit.offsetLeft + lit.offsetWidth / 2 - scroller.clientWidth / 2;
  }, [scroll]);

  const scrolls = scroll && !wrap;
  return (
    <div
      ref={scrollerRef}
      data-scroll={scrolls ? "" : undefined}
      className={cn(
        "group/track relative flex w-0 min-w-0 flex-1",
        scrolls && "-me-2.5 overflow-x-auto pe-2.5",
      )}
    >
      <div
        className={cn(
          "flex min-w-0 gap-0.5 rounded-lg bg-input/40 p-0.5",
          wrap ? "flex-1 flex-wrap" : scrolls ? "flex-none" : "flex-1",
        )}
      >
        {props.children}
      </div>
    </div>
  );
}

/** A segment's width with its whole name, though the track may have cut it short. */
function naturalWidth(segment: HTMLElement) {
  const word = segment.querySelector<HTMLElement>("[data-pick-word]");
  return word ? segment.offsetWidth - word.offsetWidth + word.scrollWidth : segment.scrollWidth;
}

const px = (value: string) => Number.parseFloat(value) || 0;
