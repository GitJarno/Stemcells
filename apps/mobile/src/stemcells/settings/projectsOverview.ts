// Pure ordering and subtitle formatting for the inline project list inside Settings › Projects
// (`ProjectsOverviewList.tsx`). Kept dependency-free so unit tests need no native mocks.

export interface SettingsProjectMember {
  readonly environmentId: string;
  readonly workspaceRoot: string;
}

export interface SettingsProjectGroup<
  TMember extends SettingsProjectMember = SettingsProjectMember,
> {
  readonly key: string;
  readonly label: string;
  readonly pinned: boolean;
  readonly archived: boolean;
  readonly representative: TMember;
  readonly members: ReadonlyArray<{ readonly project: TMember }>;
}

export interface SettingsProjectRow<TMember extends SettingsProjectMember = SettingsProjectMember> {
  readonly key: string;
  readonly label: string;
  readonly pinned: boolean;
  readonly archived: boolean;
  readonly representative: TMember;
  readonly members: ReadonlyArray<TMember>;
  readonly subtitle: string;
}

export interface PartitionedSettingsProjects<
  TMember extends SettingsProjectMember = SettingsProjectMember,
> {
  readonly active: ReadonlyArray<SettingsProjectRow<TMember>>;
  readonly archived: ReadonlyArray<SettingsProjectRow<TMember>>;
}

/** Subtitle for a project row in Settings › Projects: checkout count when grouped, else path. */
export function formatProjectCheckoutSubtitle(
  members: ReadonlyArray<Pick<SettingsProjectMember, "workspaceRoot">>,
): string {
  if (members.length > 1) {
    return `${members.length} checkouts`;
  }
  return members[0]?.workspaceRoot ?? "";
}

/**
 * Splits selectable project groups into Active (pinned first) and Archived sections for the
 * currently selected connected environments.
 */
export function partitionSettingsProjects<TMember extends SettingsProjectMember>(
  groups: ReadonlyArray<SettingsProjectGroup<TMember>>,
  selectedEnvironmentIds: ReadonlySet<string>,
): PartitionedSettingsProjects<TMember> {
  const pinnedActive: SettingsProjectRow<TMember>[] = [];
  const regularActive: SettingsProjectRow<TMember>[] = [];
  const archived: SettingsProjectRow<TMember>[] = [];

  for (const group of groups) {
    const visibleMembers = group.members
      .map((entry) => entry.project)
      .filter((project) => selectedEnvironmentIds.has(project.environmentId));
    if (visibleMembers.length === 0) continue;

    const representative = visibleMembers.includes(group.representative)
      ? group.representative
      : visibleMembers[0]!;

    const row: SettingsProjectRow<TMember> = {
      key: group.key,
      label: group.label,
      pinned: group.pinned,
      archived: group.archived,
      representative,
      members: visibleMembers,
      subtitle: formatProjectCheckoutSubtitle(visibleMembers),
    };

    if (group.archived) {
      archived.push(row);
    } else if (group.pinned) {
      pinnedActive.push(row);
    } else {
      regularActive.push(row);
    }
  }

  return {
    active: [...pinnedActive, ...regularActive],
    archived,
  };
}
