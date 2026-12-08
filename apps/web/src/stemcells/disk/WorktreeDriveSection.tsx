import { useState } from "react";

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
import { DISK_WORKTREES, diskBytes } from "../../../../../stemcells/words/disk.ts";
import {
  worktreeDriveOffer,
  worktreeDrivePresentation,
  type WorktreeDriveAnswer,
} from "./worktreeDrive";
import { chooseWorktreeDrive } from "./worktreeDriveReading";

// Settings › Disk and Settings › Worktrees: choose which connected drive holds new worktrees,
// see USB 2.0 link-speed warnings, and fall back cleanly when the drive is disconnected.

const STARTUP_VALUE = "startup";

const reportFailure = (reason: string | null) =>
  toastManager.add({
    type: "error",
    title: DISK_WORKTREES.failed,
    ...(reason === null ? {} : { description: reason }),
  });

/** Inline action on the worktrees finding row in Settings › Disk. */
export function WorktreeDriveControl(props: {
  readonly environmentId: EnvironmentId;
  readonly status: WorktreeDriveAnswer | null;
}) {
  const { environmentId, status } = props;
  const [saving, setSaving] = useState(false);
  if (status === null || status.where === "drive") return null;
  const offer = worktreeDriveOffer(status);
  if (offer.length === 0) return null;

  const choose = async (driveId: string, driveName: string) => {
    setSaving(true);
    const result = await chooseWorktreeDrive(environmentId, driveId);
    setSaving(false);
    if (result.ok) {
      toastManager.add({ type: "success", title: DISK_WORKTREES.switched(driveName) });
    } else {
      reportFailure(result.reason ?? DISK_WORKTREES.unreachable);
    }
  };

  if (offer.length === 1) {
    const [drive] = offer as [(typeof offer)[number]];
    return (
      <Button
        size="xs"
        variant="outline"
        disabled={saving}
        onClick={() => void choose(drive.id, drive.name)}
      >
        {saving ? <Spinner size="xs" /> : null}
        {DISK_WORKTREES.pickDrive(drive.name)}
      </Button>
    );
  }
  return (
    <Select<string>
      value={null}
      onValueChange={(driveId) => {
        const picked = offer.find((each) => each.id === driveId);
        if (picked !== undefined) void choose(picked.id, picked.name);
      }}
    >
      <SelectTrigger size="xs" aria-label={DISK_WORKTREES.pickDriveMenu} disabled={saving}>
        <SelectValue placeholder={DISK_WORKTREES.pickDriveMenu} />
      </SelectTrigger>
      <SelectPopup>
        {offer.map((drive) => (
          <SelectItem key={drive.id} value={drive.id}>
            {`${drive.name} · ${diskBytes(drive.free)} free${drive.slowLink ? " · USB 2.0" : ""}`}
          </SelectItem>
        ))}
      </SelectPopup>
    </Select>
  );
}

/** Shared SettingsRow for choosing which drive new worktrees land on. */
export function WorktreeDriveRow(props: {
  readonly environmentId: EnvironmentId;
  readonly status: WorktreeDriveAnswer | null;
}) {
  const { environmentId, status } = props;
  const [saving, setSaving] = useState(false);
  const view = worktreeDrivePresentation(status);
  if (!view.visible || status === null) return null;

  const choose = async (next: string | null, label?: string) => {
    setSaving(true);
    const result = await chooseWorktreeDrive(environmentId, next);
    setSaving(false);
    if (result.ok) {
      toastManager.add({
        type: "success",
        title: next === null ? DISK_WORKTREES.switchedBack : DISK_WORKTREES.switched(label ?? ""),
      });
    } else {
      reportFailure(result.reason ?? DISK_WORKTREES.unreachable);
    }
  };

  const disconnectedDrive = status.where === "drive" && status.drive?.connected === false;

  return (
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
        <span className="block space-y-1">
          <span className={view.tone === "error" ? "block text-destructive-foreground" : "block"}>
            {view.description}
          </span>
          {view.warnings.map((warning) => (
            <span key={warning} className="block text-warning-foreground">
              {warning}
            </span>
          ))}
        </span>
      }
      control={
        <span className="flex items-center gap-2">
          {disconnectedDrive ? (
            <Button size="xs" variant="outline" disabled={saving} onClick={() => void choose(null)}>
              {saving ? <Spinner size="xs" /> : null}
              {DISK_WORKTREES.backToMac}
            </Button>
          ) : (
            <Select<string>
              value={view.selectedValue}
              onValueChange={(value) => {
                if (value === STARTUP_VALUE) {
                  if (status.where !== "startup") void choose(null);
                  return;
                }
                const picked = status.eligibleDrives.find((drive) => drive.id === value);
                if (picked !== undefined && picked.id !== status.drive?.id) {
                  void choose(picked.id, picked.name);
                }
              }}
            >
              <SelectTrigger
                size="sm"
                className="min-w-36"
                aria-label={DISK_WORKTREES.title}
                disabled={saving}
              >
                <SelectValue placeholder={DISK_WORKTREES.thisMac}>
                  {view.selectedValue === STARTUP_VALUE
                    ? DISK_WORKTREES.thisMac
                    : (status.drive?.name ?? "Custom")}
                </SelectValue>
              </SelectTrigger>
              <SelectPopup align="end" alignItemWithTrigger={false}>
                <SelectItem value={STARTUP_VALUE}>{DISK_WORKTREES.thisMac}</SelectItem>
                {status.eligibleDrives.map((drive) => (
                  <SelectItem key={drive.id} value={drive.id}>
                    {`${drive.name} · ${diskBytes(drive.free)} free${drive.slowLink ? " · USB 2.0" : ""}`}
                  </SelectItem>
                ))}
              </SelectPopup>
            </Select>
          )}
        </span>
      }
    />
  );
}

/** Dedicated section in Settings › Disk whenever an eligible drive or external worktree drive exists. */
export function WorktreeDriveSection(props: {
  readonly environmentId: EnvironmentId;
  readonly status: WorktreeDriveAnswer | null;
}) {
  const view = worktreeDrivePresentation(props.status);
  if (!view.visible) return null;
  return (
    <SettingsSection id="disk-worktree-drive" title={DISK_WORKTREES.section}>
      <WorktreeDriveRow environmentId={props.environmentId} status={props.status} />
    </SettingsSection>
  );
}
