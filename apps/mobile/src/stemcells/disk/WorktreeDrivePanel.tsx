import { useState } from "react";
import { View } from "react-native";

import { DISK_WORKTREES, diskBytes } from "../../../../../stemcells/words/disk.ts";
import { AppText, Button, Dialog, SettingsSection } from "../upstream/disk";
import { worktreeDriveOffer, worktreeDrivePresentation, type WorktreeDriveAnswer } from "./kit";
import { chooseWorktreeDrive } from "./worktreeDrive";

// The phone's worktree drive control, matching the Mac's `WorktreeDriveSection.tsx`.

const failed = (reason: string | null) =>
  Dialog.alert(DISK_WORKTREES.failed, reason ?? DISK_WORKTREES.unreachable);

/** Under the worktrees finding: quick switch to an eligible external drive. */
export function WorktreeDriveButton(props: {
  readonly environmentId: string;
  readonly status: WorktreeDriveAnswer | null;
}) {
  const { environmentId, status } = props;
  const [saving, setSaving] = useState(false);
  if (status === null || status.where === "drive") return null;
  const offer = worktreeDriveOffer(status);
  if (offer.length === 0) return null;

  const pick = async (driveId: string) => {
    setSaving(true);
    const result = await chooseWorktreeDrive(environmentId, driveId);
    setSaving(false);
    if (!result.ok) failed(result.reason);
  };

  const choose = () =>
    Dialog.alert(DISK_WORKTREES.pickDriveMenu, DISK_WORKTREES.onMacNote, [
      ...offer.map((drive) => ({
        text: `${drive.name} · ${diskBytes(drive.free)} free${drive.slowLink ? " · USB 2.0" : ""}`,
        onPress: () => void pick(drive.id),
      })),
      { text: "Cancel", style: "cancel" as const },
    ]);

  return (
    <View className="-mb-2 -ml-5 items-start">
      <Button
        label={
          offer.length === 1
            ? DISK_WORKTREES.pickDrive(offer[0]!.name)
            : DISK_WORKTREES.pickDriveMenu
        }
        tone="text"
        size="compact"
        loading={saving}
        onPress={() => (offer.length === 1 ? void pick(offer[0]!.id) : choose())}
      />
    </View>
  );
}

/** Worktree drive section in the phone's Disk screen. */
export function WorktreeDriveSection(props: {
  readonly environmentId: string;
  readonly status: WorktreeDriveAnswer | null;
}) {
  const { environmentId, status } = props;
  const [saving, setSaving] = useState(false);
  const view = worktreeDrivePresentation(status);
  if (!view.visible || status === null) return null;

  const choose = async (driveId: string | null) => {
    setSaving(true);
    const result = await chooseWorktreeDrive(environmentId, driveId);
    setSaving(false);
    if (!result.ok) failed(result.reason);
  };

  const openPicker = () =>
    Dialog.alert(DISK_WORKTREES.title, DISK_WORKTREES.onMacNote, [
      ...(status.where !== "startup"
        ? [{ text: DISK_WORKTREES.thisMac, onPress: () => void choose(null) }]
        : []),
      ...status.eligibleDrives
        .filter((drive) => drive.id !== status.drive?.id)
        .map((drive) => ({
          text: `${drive.name} · ${diskBytes(drive.free)} free${drive.slowLink ? " · USB 2.0" : ""}`,
          onPress: () => void choose(drive.id),
        })),
      { text: "Cancel", style: "cancel" as const },
    ]);

  const disconnectedDrive = status.where === "drive" && status.drive?.connected === false;
  const hasChoices =
    status.where !== "startup" ||
    status.eligibleDrives.some((drive) => drive.id !== status.drive?.id);

  return (
    <SettingsSection title={DISK_WORKTREES.section}>
      <View className="gap-1.5 bg-grouped-card px-4 py-3">
        <AppText textRole="body" className="text-foreground">
          {view.title}
        </AppText>
        <AppText
          textRole="footnote"
          className={view.tone === "error" ? "text-destructive" : "text-foreground-muted"}
        >
          {view.description}
        </AppText>
        {view.warnings.map((warning) => (
          <AppText key={warning} textRole="footnote" className="text-warning">
            {warning}
          </AppText>
        ))}
        {disconnectedDrive ? (
          <View className="-mb-2 -ml-5 items-start">
            <Button
              label={DISK_WORKTREES.backToMac}
              tone="text"
              size="compact"
              loading={saving}
              onPress={() => void choose(null)}
            />
          </View>
        ) : hasChoices ? (
          <View className="-mb-2 -ml-5 items-start">
            <Button
              label={status.where === "drive" ? "Change drive…" : DISK_WORKTREES.pickDriveMenu}
              tone="text"
              size="compact"
              loading={saving}
              onPress={openPicker}
            />
          </View>
        ) : null}
      </View>
    </SettingsSection>
  );
}
