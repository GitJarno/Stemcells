// An agent's track in the pick: its families in equal segments. When their whole names don't all
// fit, it folds (`foldLine`, as the phone's): as many as fit, the lit one among them, and a round
// "+N" beside the track whose menu holds the rest. A search's hits wrap instead.
import {
  type ReactNode,
  type RefObject,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

import { observeResize } from "../upstream/modelPick";
import { cn } from "../upstream/ui";
import { foldLine } from "./fold";

/** The track's inset and its segments' gap (`p-0.5`, `gap-0.5`), and the "+N" with its gap. */
const INSET = 2;
const GAP = 2;
const MORE = 28 + 6;

interface Measure {
  readonly room: number;
  readonly widths: readonly number[];
}

/** Which of `items` the track shows and which fold behind its "+N", measured on the track. */
export function usePickFold<T>(items: readonly T[], lit: number, wrap: boolean) {
  const rowRef = useRef<HTMLDivElement>(null);
  const wordsRef = useRef<HTMLDivElement>(null);
  const [measure, setMeasure] = useState<Measure | null>(null);

  const read = useEffectEvent(() => {
    const row = rowRef.current;
    const words = wordsRef.current;
    if (wrap || !row || !words) return;
    const widths = [...words.children].map((word) => (word as HTMLElement).offsetWidth);
    const room = row.clientWidth;
    setMeasure((known) =>
      known?.room === room && known.widths.join() === widths.join() ? known : { room, widths },
    );
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- measures the names against the track again whenever the popup resizes it
  useLayoutEffect(() => {
    const row = rowRef.current;
    return row ? observeResize(row, () => read()) : undefined;
  }, []);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- measures the names before paint after each render, as they may have changed
  useLayoutEffect(() => read());

  const fold =
    wrap || measure === null || measure.widths.length !== items.length
      ? { shown: items, rest: [] }
      : foldLine(items, lit, (some, folded) => {
          const share =
            (measure.room - (folded ? MORE : 0) - INSET * 2 - GAP * (some.length - 1)) /
            some.length;
          return some.every((item) => measure.widths[items.indexOf(item)]! <= share + 0.5);
        });
  return { ...fold, rowRef, wordsRef };
}

export function PickTrack({
  rowRef,
  wordsRef,
  ...props
}: {
  readonly rowRef: RefObject<HTMLDivElement | null>;
  readonly wordsRef: RefObject<HTMLDivElement | null>;
  readonly wrap: boolean;
  /** Every name in a segment's type, one element each, measured unseen. */
  readonly words: ReactNode;
  /** The "+N", when the track folds. */
  readonly more: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <div ref={rowRef} className="relative flex w-0 min-w-0 flex-1 items-center gap-1.5">
      <div aria-hidden="true" className="invisible absolute size-0 overflow-hidden">
        <div ref={wordsRef} className="flex w-max">
          {props.words}
        </div>
      </div>
      <div
        className={cn(
          "flex min-w-0 flex-1 gap-0.5 rounded-lg bg-input/40 p-0.5",
          props.wrap && "flex-wrap",
        )}
      >
        {props.children}
      </div>
      {props.more}
    </div>
  );
}
