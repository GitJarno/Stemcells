import { useEffect, useState } from "react";
import { View } from "react-native";

import { DISK_ATTACHMENTS, diskBytes } from "../../../../../stemcells/words/disk.ts";
import { AppText, Button, Dialog, SettingsSection, useNowMinuteMs } from "../upstream/disk";
import { onAttachmentsOffloadEnded, startAttachmentTransfer } from "./attachmentsOffload";
import { attachmentsOffloadPresentation, type AttachmentsOffloadAnswer } from "./kit";

// The phone's attachment offload panel, matching `AttachmentsOffloadSection.tsx` on web.

const NUMBERS = { fontVariant: ["tabular-nums" as const] };

const failed = (reason: string | null) =>
  Dialog.alert(DISK_ATTACHMENTS.failed, reason ?? DISK_ATTACHMENTS.unreachable);

export function AttachmentsOffloadSection(props: {
  readonly environmentId: string;
  readonly status: AttachmentsOffloadAnswer | null;
}) {
  const { environmentId, status } = props;
  const nowMs = useNowMinuteMs();
  const [starting, setStarting] = useState(false);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Subscribes to external offload store completion notifications.
  useEffect(
    () =>
      onAttachmentsOffloadEnded(environmentId, (ended) => {
        if (!ended.ok) failed(ended.reason);
      }),
    [environmentId],
  );

  const view = attachmentsOffloadPresentation(status, nowMs);
  if (!view.visible || status === null) return null;

  const start = async (action: "offload" | "back", driveId?: string) => {
    setStarting(true);
    const result = await startAttachmentTransfer(environmentId, action, driveId);
    setStarting(false);
    if (!result.ok) failed(result.reason);
  };

  const openOffloadPicker = () =>
    Dialog.alert(DISK_ATTACHMENTS.offloadMenu, view.description, [
      ...view.targetDrives.map((drive) => ({
        text: `${drive.name} · ${diskBytes(drive.free)} free${drive.slowLink ? " · USB 2.0" : ""}`,
        onPress: () => void start("offload", drive.id),
      })),
      { text: "Cancel", style: "cancel" as const },
    ]);

  const confirmBringBack = () => {
    const driveName = status.drive?.name ?? "the external drive";
    Dialog.alert(DISK_ATTACHMENTS.bringBack, DISK_ATTACHMENTS.bringBackConfirm(driveName), [
      { text: "Cancel", style: "cancel" },
      { text: DISK_ATTACHMENTS.bringBack, onPress: () => void start("back") },
    ]);
  };

  return (
    <SettingsSection title={DISK_ATTACHMENTS.section}>
      <View className="gap-1.5 bg-grouped-card px-4 py-3">
        <View className="flex-row items-center gap-3">
          <AppText textRole="body" className="min-w-0 flex-1 text-foreground">
            {view.title}
          </AppText>
          {view.sizeBytes === null ? null : (
            <AppText textRole="footnote" className="text-foreground" style={NUMBERS}>
              {diskBytes(view.sizeBytes)}
            </AppText>
          )}
        </View>
        <AppText
          textRole="footnote"
          className={view.tone === "error" ? "text-destructive" : "text-foreground-muted"}
          style={NUMBERS}
        >
          {view.description}
        </AppText>
        {view.progress === null ? null : (
          <View
            accessible
            accessibilityRole="progressbar"
            accessibilityValue={{ min: 0, max: 100, now: Math.round(view.progress * 100) }}
            className="h-1 overflow-hidden rounded-full bg-border"
          >
            <View
              className="h-full rounded-full bg-primary"
              style={{ width: `${view.progress * 100}%` }}
            />
          </View>
        )}
        {view.canOffload || view.canBringBack ? (
          <View className="-mb-2 -ml-5 flex-row flex-wrap">
            {view.canOffload ? (
              <Button
                label={
                  view.targetDrives.length === 1
                    ? status.drive !== undefined
                      ? DISK_ATTACHMENTS.offloadMore(view.targetDrives[0]!.name)
                      : DISK_ATTACHMENTS.offloadTo(view.targetDrives[0]!.name)
                    : DISK_ATTACHMENTS.offloadMenu
                }
                tone="text"
                size="compact"
                loading={starting}
                onPress={() =>
                  view.targetDrives.length === 1
                    ? void start("offload", view.targetDrives[0]!.id)
                    : openOffloadPicker()
                }
              />
            ) : null}
            {view.canBringBack ? (
              <Button
                label={DISK_ATTACHMENTS.bringBack}
                tone="text"
                size="compact"
                loading={starting}
                onPress={confirmBringBack}
              />
            ) : null}
          </View>
        ) : null}
      </View>
    </SettingsSection>
  );
}
