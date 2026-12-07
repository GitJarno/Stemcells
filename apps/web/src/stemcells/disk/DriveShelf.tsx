import { useEffect, useRef, useState } from "react";

import { diskBytes } from "../../../../../stemcells/words/disk.ts";
import { type EnvironmentId, observeResize, useDiskMachines } from "../upstream/disk";
import { fieldBands, fieldLayout, SHELF_MOST_CELLS } from "./field";
import { paintShelfField } from "./fieldPainter";
import { useFieldTheme } from "./DriveHero";
import { useListedDrives } from "./diskReading";
import { diskPressure, type DiskPressure } from "./pressure";

// Every drive of every machine in one row, each a small field: where there's room, at a glance, and
// the way to look closer. Each machine answers for its own drives, through its own connection.

const TILE_FIELD_HEIGHT = 24;

const DOT_TONE: Readonly<Record<DiskPressure, string>> = {
  calm: "bg-success-foreground",
  soon: "bg-warning-foreground",
  now: "bg-error-foreground",
};

function TileField(props: {
  readonly total: number;
  readonly free: number;
  readonly warnBelow: number;
}) {
  const { total, free, warnBelow } = props;
  const canvas = useRef<HTMLCanvasElement>(null);
  const { colors, tones } = useFieldTheme();
  const tone = tones[diskPressure(free, warnBelow)];
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Draws to a canvas, and again when its size or figures change.
  useEffect(() => {
    const element = canvas.current;
    if (element === null) return undefined;
    const paint = () => {
      const width = element.parentElement?.clientWidth ?? 0;
      if (width <= 0) return;
      paintShelfField(
        element,
        fieldLayout(
          {
            total,
            bands: fieldBands({ total, free, scanning: false, counted: 0, buckets: null }),
          },
          { width, height: TILE_FIELD_HEIGHT },
          SHELF_MOST_CELLS,
        ),
        colors,
        tone,
      );
    };
    paint();
    return element.parentElement ? observeResize(element.parentElement, paint) : undefined;
  }, [total, free, colors, tone]);
  return (
    <div className="my-1.5 h-6 overflow-hidden">
      <canvas ref={canvas} aria-hidden className="block w-full" />
    </div>
  );
}

const TILE =
  "min-w-28 flex-1 rounded-xl border px-2.5 py-2 text-left outline-none transition-colors focus-visible:border-ring";

interface MachineTotals {
  readonly drives: number;
  readonly free: number;
  readonly total: number;
}

/**
 * A machine's drives. Null while it has none to show; a server with no drives route still answers
 * for its home's disk (its host resources). Alone in the row, a single drive shows no tile at all.
 */
function MachineDrives(props: {
  readonly environmentId: EnvironmentId;
  readonly label: string;
  readonly connected: boolean;
  readonly alone: boolean;
  readonly selected: string | null;
  readonly onSelect: (environmentId: EnvironmentId, driveId: string) => void;
  readonly onTotals: (environmentId: EnvironmentId, totals: MachineTotals | null) => void;
}) {
  const { environmentId, connected, selected, onTotals } = props;
  const { drives, warnBelow, unreadable } = useListedDrives(
    connected ? environmentId : null,
    props.label,
  );
  const freeSum = drives.reduce((sum, drive) => sum + drive.free, 0);
  const totalSum = drives.reduce((sum, drive) => sum + drive.total, 0);
  const driveCount = drives.length;

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Reports this machine's drive totals to the fleet summary bar above the shelf.
  useEffect(() => {
    onTotals(
      environmentId,
      connected && driveCount > 0 ? { drives: driveCount, free: freeSum, total: totalSum } : null,
    );
    return () => onTotals(environmentId, null);
  }, [environmentId, connected, driveCount, freeSum, totalSum, onTotals]);

  if (props.alone && drives.length < 2) return null;
  return (
    <div className="min-w-0" style={{ flex: `${Math.max(1, drives.length)} 1 0` }}>
      <h3 className="mb-1.5 ml-px flex items-center gap-1.5 truncate text-2xs font-medium text-muted-foreground">
        <span
          aria-hidden
          className={`size-1.5 shrink-0 rounded-full ${connected ? "bg-success-foreground/80" : "bg-muted-foreground/40"}`}
        />
        <span className="truncate">{props.label}</span>
      </h3>
      <div className="flex gap-1.5">
        {!connected || drives.length === 0 ? (
          <div className={`${TILE} border-dashed border-border text-xs text-muted-foreground`}>
            {!connected ? "Not connected" : unreadable ? "Free space unknown" : "Reading the disk…"}
          </div>
        ) : (
          drives.map((drive) => {
            const on = selected === drive.id;
            const pressure = diskPressure(drive.free, warnBelow);
            return (
              <button
                key={drive.id}
                type="button"
                aria-pressed={on}
                aria-label={`${drive.name}, ${diskBytes(drive.free)} free of ${diskBytes(drive.total)}`}
                onClick={() => props.onSelect(environmentId, drive.id)}
                className={`${TILE} ${on ? "border-foreground/20 bg-card shadow-xs" : "border-border hover:bg-accent/60"}`}
              >
                <span className="flex items-center gap-1.5">
                  <span
                    aria-hidden
                    className={`size-1.5 shrink-0 rounded-full ${DOT_TONE[pressure]}`}
                  />
                  <span
                    className={`block min-w-0 truncate text-xs font-medium ${on ? "text-foreground" : "text-muted-foreground"}`}
                  >
                    {drive.name}
                  </span>
                </span>
                <TileField total={drive.total} free={drive.free} warnBelow={warnBelow} />
                <span className="flex items-baseline justify-between gap-2 text-2xs text-muted-foreground tabular-nums">
                  <span className="truncate">
                    <span className="font-medium text-foreground">{diskBytes(drive.free)}</span>{" "}
                    free
                  </span>
                  <span className="shrink-0 opacity-70">{diskBytes(drive.total)}</span>
                </span>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}

export function DriveShelf(props: {
  readonly environmentId: EnvironmentId | null;
  readonly driveId: string;
  readonly onSelect: (environmentId: EnvironmentId, driveId: string) => void;
}) {
  const machines = useDiskMachines();
  const [byMachine, setByMachine] = useState<Readonly<Record<string, MachineTotals>>>({});
  const onTotals = (id: EnvironmentId, totals: MachineTotals | null) => {
    setByMachine((previous) => {
      const existing = previous[id];
      if (totals === null) {
        if (existing === undefined) return previous;
        const next = { ...previous };
        delete next[id];
        return next;
      }
      if (
        existing !== undefined &&
        existing.drives === totals.drives &&
        existing.free === totals.free &&
        existing.total === totals.total
      ) {
        return previous;
      }
      return { ...previous, [id]: totals };
    });
  };
  const totalsList = Object.values(byMachine);
  const fleetDrives = totalsList.reduce((sum, entry) => sum + entry.drives, 0);
  const fleetFree = totalsList.reduce((sum, entry) => sum + entry.free, 0);
  const fleetTotal = totalsList.reduce((sum, entry) => sum + entry.total, 0);
  const showFleetSummary = machines.length > 1 || fleetDrives > 1;

  return (
    <div className="space-y-2 empty:hidden">
      {showFleetSummary && fleetDrives > 0 ? (
        <div className="flex flex-wrap items-baseline justify-between gap-2 px-0.5 text-xs text-muted-foreground tabular-nums">
          <span className="font-medium text-foreground/80">
            {machines.length > 1
              ? `Across ${machines.length} machines · ${fleetDrives} drives`
              : `${fleetDrives} drives`}
          </span>
          <span>
            <span className="font-medium text-foreground">{diskBytes(fleetFree)}</span> free of{" "}
            {diskBytes(fleetTotal)}
          </span>
        </div>
      ) : null}
      <div className="flex flex-wrap gap-3.5 empty:hidden">
        {machines.map((machine) => (
          <MachineDrives
            key={machine.environmentId}
            environmentId={machine.environmentId}
            label={machine.label}
            connected={machine.connected}
            alone={machines.length === 1}
            selected={machine.environmentId === props.environmentId ? props.driveId : null}
            onSelect={props.onSelect}
            onTotals={onTotals}
          />
        ))}
      </div>
    </div>
  );
}
