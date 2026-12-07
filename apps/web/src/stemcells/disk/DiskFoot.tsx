import { useNavigate } from "@tanstack/react-router";
import { HardDriveIcon } from "lucide-react";
import { useEffect, useState } from "react";

import {
  SidebarMenuButton,
  SidebarMenuItem,
  Tooltip,
  TooltipPopup,
  TooltipTrigger,
  useSidebar,
} from "../upstream/ui";
import { type EnvironmentId, useMachineDisk, useOtherMachines } from "../upstream/disk";
import { diskBytes } from "../../../../../stemcells/words/disk.ts";
import { useDiskFree } from "./diskReading";
import { diskPressure, FOOT_TONE, freeFigure, type DiskPressure } from "./pressure";

// The disk at the sidebar's foot, beside Settings and Usage: the space left
// on this machine's disk, green, then yellow, then red as it runs short, plus
// awareness of other connected machines so a tight remote box surfaces here too.
// A click opens Settings › Disk. Nothing shows until the first reading.

const PRESSURE_RANK: Readonly<Record<DiskPressure, number>> = {
  calm: 0,
  soon: 1,
  now: 2,
};

interface PeerDiskReading {
  readonly label: string;
  readonly free: number;
  readonly total: number;
  readonly pressure: DiskPressure;
}

function PeerDiskWatch(props: {
  readonly environmentId: EnvironmentId;
  readonly label: string;
  readonly onReading: (environmentId: EnvironmentId, reading: PeerDiskReading | null) => void;
}) {
  const { environmentId, label, onReading } = props;
  const disk = useMachineDisk(environmentId);
  const free = disk?.free;
  const total = disk?.total;
  const warnBelow = disk?.warnBelow;

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Reports each connected peer machine's disk pressure to the sidebar foot.
  useEffect(() => {
    if (free === undefined || total === undefined) {
      onReading(environmentId, null);
      return undefined;
    }
    onReading(environmentId, {
      label,
      free,
      total,
      pressure: diskPressure(free, warnBelow),
    });
    return () => onReading(environmentId, null);
  }, [environmentId, label, free, total, warnBelow, onReading]);

  return null;
}

export function DiskFoot() {
  const volume = useDiskFree();
  const others = useOtherMachines();
  const [peerDisks, setPeerDisks] = useState<Readonly<Record<string, PeerDiskReading>>>({});
  const navigate = useNavigate();
  const { isMobile, setOpenMobile } = useSidebar();

  const onReading = (environmentId: EnvironmentId, reading: PeerDiskReading | null) => {
    setPeerDisks((previous) => {
      const existing = previous[environmentId];
      if (reading === null) {
        if (existing === undefined) return previous;
        const next = { ...previous };
        delete next[environmentId];
        return next;
      }
      if (
        existing !== undefined &&
        existing.label === reading.label &&
        existing.free === reading.free &&
        existing.total === reading.total &&
        existing.pressure === reading.pressure
      ) {
        return previous;
      }
      return { ...previous, [environmentId]: reading };
    });
  };

  if (volume === null) return null;

  const ownPressure = diskPressure(volume.free, volume.warnBelow);
  const peers = Object.values(peerDisks);
  const worstPeer = peers.reduce<PeerDiskReading | null>(
    (worst, peer) =>
      worst === null ||
      PRESSURE_RANK[peer.pressure] > PRESSURE_RANK[worst.pressure] ||
      (peer.pressure === worst.pressure && peer.free < worst.free)
        ? peer
        : worst,
    null,
  );
  const alertPeer =
    worstPeer !== null &&
    worstPeer.pressure !== "calm" &&
    PRESSURE_RANK[worstPeer.pressure] > PRESSURE_RANK[ownPressure]
      ? worstPeer
      : null;

  const figure = freeFigure(volume.free);
  const ownLabel = `${figure} left of ${diskBytes(volume.total)}`;
  const tooltipLines = [
    peers.length > 0 ? `This machine: ${ownLabel}` : ownLabel,
    ...peers.map((peer) => `${peer.label}: ${freeFigure(peer.free)} left`),
  ];
  const open = () => {
    if (isMobile) setOpenMobile(false);
    void navigate({ to: "/settings/disk" });
  };

  return (
    <SidebarMenuItem className="shrink-0">
      {others.map((other) => (
        <PeerDiskWatch
          key={other.environmentId}
          environmentId={other.environmentId}
          label={other.label}
          onReading={onReading}
        />
      ))}
      <Tooltip>
        <TooltipTrigger
          render={
            <SidebarMenuButton
              aria-label={`Disk: ${tooltipLines.join(", ")}`}
              className="w-auto"
              onClick={open}
            >
              <HardDriveIcon />
              <span className={`text-xs tabular-nums ${FOOT_TONE[ownPressure]}`}>{figure}</span>
              {alertPeer !== null ? (
                <span
                  aria-hidden
                  className={`size-1.5 rounded-full ${
                    alertPeer.pressure === "now" ? "bg-error-foreground" : "bg-warning-foreground"
                  }`}
                />
              ) : null}
            </SidebarMenuButton>
          }
        />
        <TooltipPopup side="top">
          <div className="space-y-0.5 tabular-nums">
            {tooltipLines.map((line) => (
              <div key={line}>{line}</div>
            ))}
          </div>
        </TooltipPopup>
      </Tooltip>
    </SidebarMenuItem>
  );
}
