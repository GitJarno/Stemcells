// Inline project list and return control for mobile Settings › Projects
// (`features/settings/SettingsProjectOverviewRouteScreen.tsx`). Lets the person tap a project
// directly on the page rather than hunting for the header/rail filter menu, and return to the
// list in one tap on split-view layouts where the detail column has no back button.

import { Pressable, View } from "react-native";

import { ProjectMark } from "../project/ProjectMark";
import {
  AppText,
  type EnvironmentId,
  type EnvironmentProject,
  groupIconFallbacks,
  NavigationRow,
  type ProjectGroup,
  SettingsSection,
  SymbolView,
} from "../upstream/projectSettings";
import { partitionSettingsProjects, type SettingsProjectRow } from "./projectsOverview";

function ProjectRowsSection(props: {
  readonly title?: string;
  readonly rows: ReadonlyArray<SettingsProjectRow<EnvironmentProject>>;
  readonly onSelect: (projectKey: string) => void;
}) {
  return (
    <SettingsSection title={props.title}>
      {props.rows.map((row, index) => (
        <View key={row.key} className={index > 0 ? "border-t border-border-subtle" : undefined}>
          <NavigationRow
            className="bg-grouped-card"
            title={row.label}
            subtitle={row.subtitle}
            subtitleNumberOfLines={1}
            subtitleEllipsizeMode="middle"
            onPress={() => props.onSelect(row.key)}
            leading={
              <ProjectMark
                project={row.representative}
                size={24}
                fallbackProjects={groupIconFallbacks(row.members, row.representative)}
              />
            }
            trailing={
              row.pinned ? (
                <View className="flex-row items-center gap-2">
                  <SymbolView
                    name="pin"
                    size={12}
                    tintColorClassName="accent-icon-muted"
                    type="monochrome"
                  />
                  <SymbolView
                    name="chevron.right"
                    size={14}
                    tintColorClassName="accent-chevron"
                    type="monochrome"
                  />
                </View>
              ) : undefined
            }
          />
        </View>
      ))}
    </SettingsSection>
  );
}

/** Tappable list of projects on the selected environments when Settings › Projects has no pick. */
export function ProjectsOverviewList(props: {
  readonly groups: ReadonlyArray<ProjectGroup>;
  readonly selectedEnvironmentIds: ReadonlySet<EnvironmentId>;
  readonly onSelect: (projectKey: string) => void;
}) {
  const { active, archived } = partitionSettingsProjects(
    props.groups,
    props.selectedEnvironmentIds,
  );

  if (active.length === 0 && archived.length === 0) {
    return (
      <AppText className="px-2 text-base text-foreground-muted">
        No projects on the selected connected environments.
      </AppText>
    );
  }

  return (
    <View className="gap-6">
      {active.length > 0 ? <ProjectRowsSection rows={active} onSelect={props.onSelect} /> : null}
      {archived.length > 0 ? (
        <ProjectRowsSection title="Archived" rows={archived} onSelect={props.onSelect} />
      ) : null}
    </View>
  );
}

/** Compact inline return row shown above a selected project's overview so switching is one tap. */
export function AllProjectsButton(props: { readonly onPress: () => void }) {
  return (
    <View className="items-start">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="All projects"
        onPress={props.onPress}
        className="min-h-11 flex-row items-center gap-1.5 rounded-full bg-grouped-card px-3.5 py-2 active:opacity-70"
      >
        <SymbolView
          name="chevron.left"
          size={13}
          tintColorClassName="accent-icon-muted"
          type="monochrome"
        />
        <AppText className="text-sm font-t3-medium text-foreground">All projects</AppText>
      </Pressable>
    </View>
  );
}
