import { useEffect, useState } from "react";

import { DISK_ATTACHMENTS, diskBytes } from "../../../../../stemcells/words/disk.ts";
import {
  Badge,
  Button,
  Select,
  SelectItem,
  SelectPopup,
  SelectTrigger,
  SelectValue,
  SettingsRow,
  SettingsSection,
  Spinner,
  toastManager,
  type EnvironmentId,
} from "../upstream/disk";
import {
  attachmentsOffloadPresentation,
  type AttachmentsOffloadAnswer,
} from "./attachmentsOffload";
import { onAttachmentsOffloadEnded, startAttachmentTransfer } from "./attachmentsOffloadReading";

// Settings › Disk: offload finalized chat attachments to a connected external drive and bring
// them back anytime. New uploads stay local so unplugging never interrupts chats.

const reportFailure = (reason: string | null) =>
  toastManager.add({
    type: "error",
    title: DISK_ATTACHMENTS.failed,
    ...(reason === null ? {} : { description: reason }),
  });

export function AttachmentsOffloadSection(props: {
  readonly environmentId: EnvironmentId;
  readonly status: AttachmentsOffloadAnswer | null;
  readonly nowMs: number;
}) {
  const { environmentId, status, nowMs } = props;
  const [starting, setStarting] = useState(false);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Subscribes to external offload store completion notifications for toast feedback.
  useEffect(
    () =>
      onAttachmentsOffloadEnded(environmentId, (ended) => {
        if (ended.ok) {
          toastManager.add({
            type: "success",
            title:
              ended.direction === "offload"
                ? DISK_ATTACHMENTS.offloadedDone(ended.driveName, diskBytes(ended.movedBytes))
                : DISK_ATTACHMENTS.broughtBackDone(diskBytes(ended.movedBytes)),
          });
        } else {
          reportFailure(ended.reason);
        }
      }),
    [environmentId],
  );

  const view = attachmentsOffloadPresentation(status, nowMs);
  if (!view.visible || status === null) return null;

  const start = async (action: "offload" | "back", driveId?: string) => {
    setStarting(true);
    const result = await startAttachmentTransfer(environmentId, action, driveId);
    setStarting(false);
    if (!result.ok) reportFailure(result.reason ?? DISK_ATTACHMENTS.unreachable);
  };

  const disconnectedDrive = status.drive !== undefined && !status.drive.connected;

  return (
    <SettingsSection id="disk-attachments-offload" title={DISK_ATTACHMENTS.section}>
      <SettingsRow
        title={
          <span className="flex flex-wrap items-center gap-1.5">
            {view.title}
            {status.drive?.connected && status.drive.slowLink ? (
              <Badge size="sm" variant="warning">
                USB 2.0
              </Badge>
            ) : null}
            {disconnectedDrive ? (
              <Badge size="sm" variant="warning">
                Disconnected
              </Badge>
            ) : null}
          </span>
        }
        description={
          <span className="block space-y-2">
            <span className={view.tone === "error" ? "block text-destructive-foreground" : "block"}>
              {view.description}
            </span>
            {view.progress === null ? null : (
              <span
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(view.progress * 100)}
                className="block h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-border"
              >
                <span
                  className="block h-full rounded-full bg-primary transition-[width] duration-300"
                  style={{ width: `${view.progress * 100}%` }}
                />
              </span>
            )}
          </span>
        }
        control={
          <span className="flex flex-wrap items-center justify-end gap-2">
            {view.sizeBytes === null ? null : (
              <span className="text-sm text-foreground tabular-nums">
                {diskBytes(view.sizeBytes)}
              </span>
            )}
            {view.canOffload && view.targetDrives.length === 1 ? (
              <Button
                size="xs"
                variant="outline"
                disabled={starting}
                onClick={() => void start("offload", view.targetDrives[0]!.id)}
              >
                {starting ? <Spinner size="xs" /> : null}
                {status.drive !== undefined
                  ? DISK_ATTACHMENTS.offloadMore(view.targetDrives[0]!.name)
                  : DISK_ATTACHMENTS.offloadTo(view.targetDrives[0]!.name)}
              </Button>
            ) : view.canOffload && view.targetDrives.length > 1 ? (
              <Select<string>
                value={null}
                onValueChange={(driveId) => {
                  const picked = view.targetDrives.find((each) => each.id === driveId);
                  if (picked !== undefined) void start("offload", picked.id);
                }}
              >
                <SelectTrigger
                  size="xs"
                  aria-label={DISK_ATTACHMENTS.offloadMenu}
                  disabled={starting}
                >
                  <SelectValue placeholder={DISK_ATTACHMENTS.offloadMenu} />
                </SelectTrigger>
                <SelectPopup align="end" alignItemWithTrigger={false}>
                  {view.targetDrives.map((drive) => (
                    <SelectItem key={drive.id} value={drive.id}>
                      {`${drive.name} · ${diskBytes(drive.free)} free${drive.slowLink ? " · USB 2.0" : ""}`}
                    </SelectItem>
                  ))}
                </SelectPopup>
              </Select>
            ) : null}
            {view.canBringBack ? (
              <Button
                size="xs"
                variant="outline"
                disabled={starting}
                onClick={() => void start("back")}
              >
                {starting ? <Spinner size="xs" /> : null}
                {DISK_ATTACHMENTS.bringBack}
              </Button>
            ) : null}
          </span>
        }
      />
    </SettingsSection>
  );
}
