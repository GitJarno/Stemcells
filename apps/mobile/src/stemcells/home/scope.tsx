// The status capsule in the home's header: Project, a menu that stays open while you tick any
// number (`picks.ts`), then Machines and Plan, each opening a sheet. T3's workspace toolbar
// hands its trailing items here at its seam (`features/layout/workspace/WorkspaceToolbar.tsx`).

import { type ReactElement } from "react";
import { View } from "react-native";

import { ActivePlanRings } from "../limits/PlanRing";
import { useKnownMachines } from "../machines/known";
import { MachinesFace } from "../machines/MachinesFace";
import { ProjectMark } from "../project/ProjectMark";
import { buildHomeProjectScopes } from "../upstream/cells";
import { useHasLimits } from "../upstream/limits";
import {
  Menu,
  SymbolView,
  Toolbar,
  useHomeListOptions,
  useHomeSidebar,
  useProjects,
  useUprightPhone,
} from "../upstream/home";
import { inEffect, toggled } from "./picks";
import { holdSkyAnchor, movedSkyAnchor } from "./skyAnchor";
import { setPicks, usePicks } from "./usePicks";

const ALL = "all";

/**
 * Between the faces. A glyph leaves air in its 36 points and a battery or a ring nearly fills
 * its own, so this is what keeps a battery off the folder.
 */
const BETWEEN = 6;
/**
 * On an upright iPhone UIKit sets its search button in the same glass, a wide step after ours:
 * taken back, the button stands as far from our last face as our faces stand from each other.
 */
const BEFORE_SEARCH = -8;

export function useHomeScopeItems(): ReactElement[] {
  // The rings stay when a chat stands beside the home: the capsule is the fleet's.
  const hasLimits = useHasLimits();
  const sidebar = useHomeSidebar();
  const searchFollows = useUprightPhone() === "phone";
  const projects = useProjects();
  const machines = useKnownMachines();
  const { options } = useHomeListOptions(new Set(machines.map((machine) => machine.id)));
  const picks = usePicks();
  const machineIds = machines.map((machine) => String(machine.id));
  const pickedMachines = inEffect(picks.machines, machineIds);
  // Keys from every machine's projects, so a pick holds as machines are ticked.
  const scopes = buildHomeProjectScopes({
    projects,
    environmentId: null,
    projectGroupingMode: options.projectGroupingMode,
  });
  const listed = scopes.filter(
    (scope) =>
      pickedMachines.length === 0 ||
      scope.projectRefs.some((ref) => pickedMachines.includes(String(ref.environmentId))),
  );
  const listedKeys = listed.map((scope) => scope.key);
  // A project on none of the machines picked narrows nothing, as the home reads it.
  const pickedProjects = inEffect(picks.projects, listedKeys);
  const chosen = listed.filter((scope) => pickedProjects.includes(scope.key));

  // One item, so the three stand in one glass whatever UIKit does between its own bar items, and
  // a face that comes or goes resizes that glass instead of leaving a slot in the bar. Each face
  // is its own 36-point target.
  return [
    <Toolbar.Custom key="capsule">
      <View
        className="flex-row items-center"
        style={{ gap: BETWEEN, marginRight: searchFollows ? BEFORE_SEARCH : 0 }}
      >
        <Menu
          title="Projects"
          // Ticking leaves the menu open for the next tick; "All" closes it, being done.
          actions={[
            {
              id: ALL,
              title: "All projects",
              state: chosen.length === 0 ? "on" : "off",
              attributes: { keepsMenuPresented: false },
            },
            ...listed.map((scope) => ({
              id: scope.key,
              title: scope.title,
              state: pickedProjects.includes(scope.key) ? ("on" as const) : ("off" as const),
              attributes: { keepsMenuPresented: true },
            })),
          ]}
          onPressAction={({ nativeEvent }) => {
            const id = nativeEvent.event;
            setPicks((now) => ({
              ...now,
              projects:
                id === ALL ? [] : toggled(inEffect(now.projects, listedKeys), id, listedKeys),
            }));
          }}
          accessibilityLabel={
            chosen.length === 0
              ? "All projects"
              : `Projects: ${chosen.map((scope) => scope.title).join(", ")}`
          }
          accessibilityRole="button"
        >
          {/* The sun and the moon stand behind this one (`skyAnchor.ts`). */}
          <View
            ref={holdSkyAnchor}
            onLayout={movedSkyAnchor}
            className="h-9 w-8 items-center justify-center"
          >
            {chosen.length === 0 ? (
              <SymbolView name="folder" size={18} tintColorClassName="accent-icon" />
            ) : (
              <View className="flex-row items-center">
                {chosen.slice(0, 2).map((scope, index) => (
                  <View key={scope.key} style={index > 0 ? { marginLeft: -6 } : undefined}>
                    <ProjectMark
                      project={scope.representative}
                      size={chosen.length > 1 ? 18 : 22}
                    />
                  </View>
                ))}
              </View>
            )}
          </View>
        </Menu>
        {machines.length > 0 ? <MachinesFace /> : null}
        {hasLimits ? <ActivePlanRings limit={sidebar ? 3 : 4} /> : null}
      </View>
    </Toolbar.Custom>,
  ];
}
