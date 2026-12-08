// Replaces `apps/web/src/components/settings/StorageSettings.tsx` for upstream's settings views.
// Adds the drive picker for connected external volumes above upstream's Worktree location input,
// while leaving every other export and manual path entry untouched.

import * as UpstreamStorageSettings from "../../../components/settings/StorageSettings";
import { useSettingsScope } from "../../../components/settings/SettingsScopeContext";
import { WorktreeDriveRow } from "../../disk/WorktreeDriveSection";
import { useWorktreeDrive } from "../../disk/worktreeDriveReading";

export const { StorageCleanupSections, WorktreeCleanupSection } = UpstreamStorageSettings;

export function WorktreesDirectoryRow() {
  const { connectedEnvironments } = useSettingsScope();
  const singleEnvironmentId =
    connectedEnvironments.length === 1 ? connectedEnvironments[0]!.environmentId : null;
  const worktreeDrive = useWorktreeDrive(singleEnvironmentId);
  return (
    <>
      {singleEnvironmentId !== null ? (
        <WorktreeDriveRow environmentId={singleEnvironmentId} status={worktreeDrive} />
      ) : null}
      <UpstreamStorageSettings.WorktreesDirectoryRow />
    </>
  );
}
