// Effort as a tuner: a thin rail with a notch per level, filled cool to hot up to the chosen one
// under a round thumb, each level's word beneath its notch. A press or a drag snaps to a notch;
// the keyboard steps it as a slider. The phone draws the same (`apps/mobile/…/EffortTuner.tsx`).
import { type CSSProperties, type PointerEvent, useRef, useState } from "react";

import { cn } from "../upstream/ui";
import { EFFORT_RAMP, effortPosition, effortTone } from "./effortTone";

export interface TunerLevel {
  readonly id: string;
  readonly label: string;
}

/** The thumb's width: the notches sit half of it in from each end, so it never leaves the box. */
const THUMB = 14;
const RAMP = `linear-gradient(to right, ${EFFORT_RAMP.map(
  (stop, index) => `${stop} ${(index / (EFFORT_RAMP.length - 1)) * 100}%`,
).join(", ")})`;
const STEPS: Readonly<Record<string, number>> = {
  ArrowRight: 1,
  ArrowUp: 1,
  ArrowLeft: -1,
  ArrowDown: -1,
};

export function EffortTuner(props: {
  readonly label: string;
  readonly levels: readonly TunerLevel[];
  /** The chosen level's id; null when none is lit. */
  readonly value: string | null;
  readonly locked?: boolean;
  readonly onChange: (id: string) => void;
}) {
  const { levels } = props;
  const count = levels.length;
  const chosen = levels.findIndex((level) => level.id === props.value);
  const [dragged, setDragged] = useState<number | null>(null);
  // The notch under the pointer as events arrive, ahead of the render that shows it.
  const dragRef = useRef<number | null>(null);
  const railRef = useRef<HTMLDivElement>(null);
  const sliderRef = useRef<HTMLDivElement>(null);
  const shown = dragged ?? chosen;
  const t = effortPosition(shown, count);
  const locked = props.locked === true;

  const nearest = (clientX: number) => {
    const rect = railRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return Math.max(chosen, 0);
    const along = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    return Math.round(along * (count - 1));
  };
  const commit = (index: number) => {
    const level = levels[Math.min(count - 1, Math.max(0, index))];
    if (level && level.id !== props.value) props.onChange(level.id);
  };
  const drag = (index: number | null) => {
    dragRef.current = index;
    setDragged(index);
  };
  const press = (event: PointerEvent<HTMLDivElement>) => {
    if (locked || event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    sliderRef.current?.focus({ preventScroll: true });
    const word = (event.target as Element).closest<HTMLElement>("[data-tuner-level]");
    drag(word ? Number(word.dataset.tunerLevel) : nearest(event.clientX));
  };
  const move = (event: PointerEvent<HTMLDivElement>) => {
    if (dragRef.current === null) return;
    const next = nearest(event.clientX);
    if (next !== dragRef.current) drag(next);
  };
  const release = () => {
    const at = dragRef.current;
    if (at === null) return;
    drag(null);
    commit(at);
  };
  const along = (at: number): CSSProperties => ({ left: `${at * 100}%` });

  return (
    <div
      className={cn("flex touch-none flex-col gap-1 select-none", locked && "opacity-50")}
      onPointerDown={press}
      onPointerMove={move}
      onPointerUp={release}
      onPointerCancel={() => drag(null)}
      onLostPointerCapture={() => drag(null)}
    >
      <div
        ref={sliderRef}
        role="slider"
        tabIndex={locked ? -1 : 0}
        aria-label={props.label}
        aria-orientation="horizontal"
        aria-valuemin={0}
        aria-valuemax={count - 1}
        aria-valuenow={chosen < 0 ? undefined : chosen}
        aria-valuetext={levels[chosen]?.label}
        aria-disabled={locked || undefined}
        // T3's picker focuses the chosen level, else the column's first row.
        data-effort-level={!locked && chosen >= 0 ? "" : undefined}
        data-effort-row={!locked && chosen < 0 ? "" : undefined}
        className={cn(
          "group relative h-5 rounded-full outline-none",
          !locked && "cursor-pointer",
          // With no thumb to carry it, focus shows around the rail.
          shown < 0 && "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
        )}
        onKeyDown={(event) => {
          if (locked) return;
          const step = STEPS[event.key];
          let next: number;
          if (step !== undefined) next = chosen < 0 ? 0 : chosen + step;
          else if (event.key === "Home") next = 0;
          else if (event.key === "End") next = count - 1;
          else return;
          event.preventDefault();
          event.stopPropagation();
          commit(next);
        }}
      >
        <div
          ref={railRef}
          className="absolute inset-y-0"
          style={{ left: THUMB / 2, right: THUMB / 2 }}
        >
          <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-foreground/12" />
          {shown >= 0 ? (
            <div
              className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full transition-[clip-path] duration-150 ease-out motion-reduce:transition-none"
              style={{
                backgroundImage: RAMP,
                clipPath: `inset(0 ${(1 - t) * 100}% 0 0 round 9999px)`,
              }}
            />
          ) : null}
          {levels.map((level, index) => (
            <span
              key={level.id}
              aria-hidden="true"
              className={cn(
                "absolute top-1/2 size-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full",
                index <= shown ? "bg-white/80" : "bg-foreground/28",
              )}
              style={along(effortPosition(index, count))}
            />
          ))}
          {shown >= 0 ? (
            <span
              aria-hidden="true"
              className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 bg-white shadow-sm/20 transition-[left,border-color] duration-150 ease-out group-focus-visible:outline-2 group-focus-visible:outline-ring motion-reduce:transition-none"
              style={{ ...along(t), width: THUMB, height: THUMB, borderColor: effortTone(t) }}
            />
          ) : null}
        </div>
      </div>
      <div aria-hidden="true" className="relative h-4 text-xs leading-4">
        {levels.map((level, index) => (
          <span
            key={level.id}
            data-tuner-level={index}
            className={cn(
              "absolute top-0 whitespace-nowrap transition-colors",
              !locked && "cursor-pointer",
              index === shown
                ? "font-medium text-foreground"
                : index < shown
                  ? "text-muted-foreground"
                  : "text-muted-foreground/55",
            )}
            style={labelPlace(index, count)}
          >
            {level.label}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Under its notch; the ends' words stand flush with the tuner's edges instead. */
function labelPlace(index: number, count: number): CSSProperties {
  if (index === 0) return { left: 0 };
  if (index === count - 1) return { right: 0 };
  return {
    left: `calc(${THUMB / 2}px + ${effortPosition(index, count)} * (100% - ${THUMB}px))`,
    transform: "translateX(-50%)",
  };
}
