// Effort as a tuner: a track as thick as the segmented tracks beside it, filled cool to hot up to a
// ball the pointer takes and drags, each level's word beneath its notch; let go and it settles on
// the nearest. The keyboard steps it as a slider. The phone draws the same, with a tick at each
// level crossed (`apps/mobile/…/EffortTuner.tsx`).
import { type CSSProperties, type PointerEvent, useRef, useState } from "react";

import { cn } from "../upstream/ui";
import { EFFORT_RAMP, effortPosition } from "./effortTone";

export interface TunerLevel {
  readonly id: string;
  readonly label: string;
}

/** The track's inset and the ball, as a segmented track's inset and segment height. */
const INSET = 2;
const BALL = 24;
/** From the track's edge to the first and last notch: the ball's centre at either end. */
const END = INSET + BALL / 2;
/** A press this close to the ball takes hold of it where it is; farther, the ball comes to it. */
const REACH = BALL / 2 + 6;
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
  /** Where the held ball stands, 0 to 1 along its travel; null when nothing holds it. */
  const [held, setHeld] = useState<number | null>(null);
  const grab = useRef(0);
  const trackRef = useRef<HTMLDivElement>(null);
  const locked = props.locked === true;
  const nearestTo = (along: number) => Math.round(along * (count - 1));
  const shown = held === null ? chosen : nearestTo(held);
  const at = held ?? effortPosition(chosen, count);

  const alongAt = (clientX: number) => {
    const rect = trackRef.current?.getBoundingClientRect();
    const travel = (rect?.width ?? 0) - END * 2;
    if (!rect || travel <= 0) return 0;
    return Math.min(1, Math.max(0, (clientX - grab.current - rect.left - END) / travel));
  };
  const commit = (index: number) => {
    const level = levels[Math.min(count - 1, Math.max(0, index))];
    if (level && level.id !== props.value) props.onChange(level.id);
  };
  const press = (event: PointerEvent<HTMLDivElement>) => {
    if (locked || event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    trackRef.current?.focus({ preventScroll: true });
    const word = (event.target as Element).closest<HTMLElement>("[data-tuner-level]");
    if (word) {
      commit(Number(word.dataset.tunerLevel));
      return;
    }
    const rect = trackRef.current?.getBoundingClientRect();
    const centre = rect ? rect.left + END + at * (rect.width - END * 2) : 0;
    grab.current =
      chosen >= 0 && Math.abs(event.clientX - centre) <= REACH ? event.clientX - centre : 0;
    setHeld(alongAt(event.clientX));
  };
  const move = (event: PointerEvent<HTMLDivElement>) => {
    if (held !== null) setHeld(alongAt(event.clientX));
  };
  const release = () => {
    if (held === null) return;
    setHeld(null);
    commit(nearestTo(held));
  };

  return (
    <div
      className={cn("flex touch-none flex-col gap-1 select-none", locked && "opacity-50")}
      onPointerDown={press}
      onPointerMove={move}
      onPointerUp={release}
      onPointerCancel={() => setHeld(null)}
      onLostPointerCapture={() => setHeld(null)}
    >
      <div
        ref={trackRef}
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
          "group relative h-7 rounded-lg bg-input/40 outline-none",
          !locked && "cursor-pointer",
          // With no ball to carry it, focus shows around the track.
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
        {shown >= 0 ? (
          <div
            className={cn(
              "absolute rounded-full",
              held === null &&
                "transition-[clip-path] duration-200 ease-out motion-reduce:transition-none",
            )}
            style={{
              inset: INSET,
              backgroundImage: RAMP,
              clipPath: `inset(0 calc(${1 - at} * (100% - ${BALL}px)) 0 0 round 9999px)`,
            }}
          />
        ) : null}
        <div className="absolute inset-y-0" style={{ left: END, right: END }}>
          {levels.map((level, index) => (
            <span
              key={level.id}
              aria-hidden="true"
              className={cn(
                "absolute top-1/2 size-1 -translate-x-1/2 -translate-y-1/2 rounded-full",
                index < shown ? "bg-white/75" : "bg-foreground/25",
              )}
              style={along(effortPosition(index, count))}
            />
          ))}
          {shown >= 0 ? (
            <span
              aria-hidden="true"
              data-tuner-ball
              className={cn(
                "absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-background shadow-sm/20 group-focus-visible:outline-2 group-focus-visible:outline-ring dark:bg-input",
                held === null
                  ? "transition-[left,scale] duration-200 ease-out motion-reduce:transition-none"
                  : "scale-110 transition-[scale] duration-100",
              )}
              style={{ ...along(at), width: BALL, height: BALL }}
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

const along = (at: number): CSSProperties => ({ left: `${at * 100}%` });

/** Under its notch; the ends' words stand flush with the tuner's edges instead. */
function labelPlace(index: number, count: number): CSSProperties {
  if (index === 0) return { left: 0 };
  if (index === count - 1) return { right: 0 };
  return {
    left: `calc(${END}px + ${effortPosition(index, count)} * (100% - ${END * 2}px))`,
    transform: "translateX(-50%)",
  };
}
