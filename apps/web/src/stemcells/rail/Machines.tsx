import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";

import { chargeWords, spokenCharge } from "../../../../../stemcells/words/battery.ts";
import { diskBytes } from "../../../../../stemcells/words/disk.ts";
import {
  DISK_SETTINGS,
  DRIVE_LOW,
  driveLeft,
  FREE_UP_SPACE,
  MACHINES,
  NOT_CONNECTED,
  PHONES,
} from "../../../../../stemcells/words/machines.ts";
import { BatteryFace } from "../battery/BatteryFace";
import { batteryFaceLook } from "../battery/face";
import type { MachineBattery } from "../battery/marks";
import { useMachinesGlance } from "../battery/useMachinesGlance";
import { deviceName } from "../devices/devices";
import { openCleanupCell } from "../disk/cleanupCell";
import { useListedDrives } from "../disk/diskReading";
import { diskPressure, FOOT_TONE } from "../disk/pressure";
import { useThisMachine } from "../upstream/devices";
import {
  useDiskMachines,
  useNowMinuteMs,
  useOpenDiskCell,
  useTheme,
  type EnvironmentId,
} from "../upstream/disk";
import { Popover, PopoverPopup, PopoverTrigger } from "../upstream/ui";
import { CARD_PLACE, type CardPlace } from "./RailParts";
import "../limits/limits.css";
import "./rail.css";

type Appearance = "light" | "dark";

/**
 * The Machines face: the battery that stops Cells first, a dot on it while a drive runs low. A
 * click lists every machine, its charge and its drives. It only reads: the column lists one
 * machine's Cells. Lit on Settings › Disk.
 */
export function Machines(props: { on: boolean; place: CardPlace }) {
  const { batteries, lead, drive } = useMachinesGlance();
  const appearance = useTheme().resolvedTheme;
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const label = [
    lead === null ? MACHINES : `${MACHINES}: ${spokenCharge(lead.label, lead, lead.away)}`,
    drive === "calm" ? null : DRIVE_LOW,
  ]
    .filter((part) => part !== null)
    .join(". ");
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <button
            type="button"
            aria-label={label}
            aria-current={props.on ? "page" : undefined}
            data-stemcells-rail-plate=""
            data-stemcells-machines=""
            data-on={props.on || open ? "true" : "false"}
          />
        }
      >
        <BatteryFace battery={lead} drive={drive} appearance={appearance} />
      </PopoverTrigger>
      <PopoverPopup {...CARD_PLACE[props.place]} padding="none" width="md">
        <MachinesCard
          batteries={batteries}
          appearance={appearance}
          onClose={() => setOpen(false)}
          onDisk={() => {
            setOpen(false);
            void navigate({ to: "/settings/disk" });
          }}
        />
      </PopoverPopup>
    </Popover>
  );
}

function MachinesCard(props: {
  batteries: ReadonlyArray<MachineBattery>;
  appearance: Appearance;
  onClose: () => void;
  onDisk: () => void;
}) {
  const machines = useDiskMachines();
  const now = useNowMinuteMs();
  // This app's own session and the agents' aren't phones.
  const phones = (useThisMachine().devices ?? []).filter(
    (device) =>
      !device.current && (device.deviceType === "mobile" || device.deviceType === "tablet"),
  );
  return (
    <div data-stemcells-plans-card="" data-stemcells-machines-card="">
      <h3>{MACHINES}</h3>
      <div data-stemcells-machines-list="">
        {machines.map((machine) => (
          <Machine
            key={machine.environmentId}
            environmentId={machine.environmentId}
            label={machine.label}
            connected={machine.connected}
            battery={
              props.batteries.find((each) => each.environmentId === machine.environmentId) ?? null
            }
            appearance={props.appearance}
            now={now}
            onClose={props.onClose}
          />
        ))}
      </div>
      {phones.length > 0 ? (
        <>
          <h4>{PHONES}</h4>
          <ul data-stemcells-machines-phones="">
            {phones.map((phone) => (
              <li key={phone.sessionId}>{deviceName(phone)}</li>
            ))}
          </ul>
        </>
      ) : null}
      <button type="button" data-stemcells-plans-usage="" onClick={props.onDisk}>
        {DISK_SETTINGS}
      </button>
    </div>
  );
}

/**
 * A machine: its own battery and its charge in words, then each drive with what is left. Where
 * its startup drive runs low, Free up space opens the cleanup Cell there, as Settings › Disk does.
 */
function Machine(props: {
  environmentId: EnvironmentId;
  label: string;
  connected: boolean;
  battery: MachineBattery | null;
  appearance: Appearance;
  now: number;
  onClose: () => void;
}) {
  const { battery, connected } = props;
  const reached = connected ? props.environmentId : null;
  const { drives, warnBelow } = useListedDrives(reached, props.label);
  const openCell = useOpenDiskCell(reached);
  const [opening, setOpening] = useState(false);
  const startup = drives.find((drive) => drive.role === "startup");
  const low = startup !== undefined && diskPressure(startup.free, warnBelow) !== "calm";
  const charge =
    battery !== null
      ? chargeWords(battery, battery.away ? (props.now - battery.heardAt) / 60_000 : null)
      : connected
        ? ""
        : NOT_CONNECTED;
  const freeUp = async () => {
    if (openCell === null) return;
    setOpening(true);
    await openCleanupCell(openCell).finally(() => setOpening(false));
    props.onClose();
  };
  return (
    <section data-stemcells-machine="" data-away={battery?.away || !connected ? "" : undefined}>
      <header>
        <BatteryFace battery={battery} drive="calm" appearance={props.appearance} />
        <span>{props.label}</span>
        <small
          style={
            battery === null
              ? undefined
              : { color: batteryFaceLook(battery, props.appearance).numberColour ?? undefined }
          }
        >
          {charge}
        </small>
      </header>
      {drives.length > 0 ? (
        <ul>
          {drives.map((drive) => {
            const pressure = diskPressure(drive.free, warnBelow);
            const used = drive.total > 0 ? ((drive.total - drive.free) / drive.total) * 100 : 0;
            return (
              <li
                key={drive.id}
                data-stemcells-plans-row=""
                data-low={pressure === "calm" ? undefined : ""}
              >
                <span data-stemcells-plans-label="">{drive.name}</span>
                <span />
                <span data-stemcells-plans-used="" className={FOOT_TONE[pressure]}>
                  {driveLeft(diskBytes(drive.free))}
                </span>
                <span data-stemcells-plans-bar="">
                  <i className={FOOT_TONE[pressure]} style={{ width: `${Math.min(100, used)}%` }} />
                </span>
              </li>
            );
          })}
        </ul>
      ) : null}
      {low && openCell !== null ? (
        <button
          type="button"
          data-stemcells-machine-free=""
          disabled={opening}
          onClick={() => void freeUp()}
        >
          {FREE_UP_SPACE}
        </button>
      ) : null}
    </section>
  );
}
