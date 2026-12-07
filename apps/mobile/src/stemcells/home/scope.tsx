// The status capsule in the home's header: Project, a menu that stays open while you tick any
// number (`picks.ts`), then Machines and every active Plan disc, each opening its sheet. Once
// plans overflow the capsule's max width, the pill scrolls horizontally with subtle detent
// haptics. T3's workspace toolbar hands its trailing items here (`WorkspaceToolbar.tsx`).

import * as Haptics from "expo-haptics";
import { type ReactElement, useRef } from "react";
import { ScrollView, useWindowDimensions, View } from "react-native";

import { activePlans } from "../limits/kit";
import { PlanDisc } from "../limits/PlanRing";
import { usePlans } from "../limits/usePlans";
import { useKnownMachines } from "../machines/known";
import { MachinesFace } from "../machines/MachinesFace";
import { ProjectMark } from "../project/ProjectMark";
import { buildHomeProjectScopes } from "../upstream/cells";
import { useHasLimits, useNowMinuteMs } from "../upstream/limits";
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
import { PILL_GAP, PILL_PLAN, pillLayout, pillMaxWidth, pillTickIndex } from "./pill";
import { holdSkyAnchor, movedSkyAnchor } from "./skyAnchor";
import { setPicks, usePicks } from "./usePicks";

const ALL = "all";

/**
 * On an upright iPhone UIKit sets its search button in the same glass, a wide step after ours:
 * taken back, the button stands as far from our last face as our faces stand from each other.
 */
const BEFORE_SEARCH = -8;

/**
 * The capsule's own component, so live limit updates redraw inside the glass without rebuilding
 * UIKit's native toolbar item. Caps width and enables horizontal scroll + minimal detent haptics
 * once plans exceed the bar's room.
 */
function StatusCapsule(props: {
  readonly folder: ReactElement;
  readonly hasBattery: boolean;
  readonly hasLimits: boolean;
  readonly sidebar: boolean;
  readonly searchFollows: boolean;
}) {
  const { width: windowWidth } = useWindowDimensions();
  const now = useNowMinuteMs();
  const { plans, ring } = usePlans(now, null);
  const shown = props.hasLimits ? activePlans(plans, ring) : [];
  const maxWidth = pillMaxWidth(windowWidth, props.sidebar, props.searchFollows);
  const layout = pillLayout({
    hasBattery: props.hasBattery,
    planCount: shown.length,
    maxWidth,
  });
  const activeDrag = useRef(false);
  const lastTick = useRef(0);

  const faces = (
    <>
      {props.folder}
      {props.hasBattery ? <MachinesFace /> : null}
      {shown.map((plan) => (
        <PlanDisc key={plan.account.key} plan={plan} now={now} slotWidth={PILL_PLAN} />
      ))}
    </>
  );

  if (!layout.overflows) {
    return (
      <View
        className="h-9 flex-row items-center"
        style={{ gap: PILL_GAP, marginRight: props.searchFollows ? BEFORE_SEARCH : 0 }}
      >
        {faces}
      </View>
    );
  }

  return (
    <View
      className="h-9 overflow-hidden"
      style={{ width: layout.width, marginRight: props.searchFollows ? BEFORE_SEARCH : 0 }}
    >
      <ScrollView
        horizontal
        bounces
        decelerationRate="fast"
        showsHorizontalScrollIndicator={false}
        scrollEventThrottle={16}
        onScrollBeginDrag={() => {
          activeDrag.current = true;
        }}
        onMomentumScrollEnd={() => {
          activeDrag.current = false;
        }}
        onScrollEndDrag={(event) => {
          const vx = event.nativeEvent.velocity?.x ?? 0;
          if (Math.abs(vx) < 0.05) activeDrag.current = false;
        }}
        onScroll={(event) => {
          const tick = pillTickIndex(event.nativeEvent.contentOffset.x, layout.itemCount);
          if (tick === lastTick.current) return;
          lastTick.current = tick;
          if (activeDrag.current) void Haptics.selectionAsync();
        }}
        contentContainerStyle={{ flexDirection: "row", alignItems: "center", gap: PILL_GAP }}
      >
        {faces}
      </ScrollView>
    </View>
  );
}

export function useHomeScopeItems(): ReactElement[] {
  // The discs stay when a chat stands beside the home: the capsule is the fleet's.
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

  const folder = (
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
          projects: id === ALL ? [] : toggled(inEffect(now.projects, listedKeys), id, listedKeys),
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
                <ProjectMark project={scope.representative} size={chosen.length > 1 ? 18 : 22} />
              </View>
            ))}
          </View>
        )}
      </View>
    </Menu>
  );

  // One item, so all faces stand in one glass whatever UIKit does between its own bar items, and
  // a face that comes or goes resizes that glass up to its cap instead of leaving a slot.
  return [
    <Toolbar.Custom key="capsule">
      <StatusCapsule
        folder={folder}
        hasBattery={machines.length > 0}
        hasLimits={hasLimits}
        sidebar={sidebar}
        searchFollows={searchFollows}
      />
    </Toolbar.Custom>,
  ];
}
