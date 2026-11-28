// The Machines list, in a sheet the capsule's face opens (`sheet.ts`), as the plans' is
// (`limits/PlanSheet.tsx`): each machine's name, its charge in words and its drives with what is
// left; "Free up space" where its own disk runs low. With two machines or more, a tick narrows
// the home to a machine (`home/picks.ts`).

import { useState } from "react";
import { Modal, Pressable, ScrollView, View } from "react-native";

import { diskBytes } from "../../../../../stemcells/words/disk.ts";
import {
  ALL_MACHINES,
  driveLeft,
  FREE_UP_SPACE,
  MACHINE_DISK,
  MACHINES,
  MACHINES_NARROW,
} from "../../../../../stemcells/words/machines.ts";
import { batteryFaceLook } from "../battery/face";
import { leadBattery, type MachineBattery } from "../battery/marks";
import { useBatteries } from "../battery/useBatteries";
import { useDrives } from "../disk/drives";
import { diskPressure, STARTUP_DRIVE } from "../disk/kit";
import { useFreeSpace } from "../disk/useFreeSpace";
import { useWarnBelow } from "../disk/warn";
import { inEffect, toggled } from "../home/picks";
import { useMinute } from "../home/state";
import { setPicks, usePicks } from "../home/usePicks";
import { useAppearancePreferences } from "../upstream/battery";
import {
  AppText,
  Button,
  SymbolView,
  useDiskTheme,
  useMachineDisk,
  useMachines,
} from "../upstream/disk";
import { ENVIRONMENT_MACHINE_SYMBOLS } from "../upstream/home";
import { useKnownMachines } from "./known";
import { inListOrder, machineLine, usedShare } from "./rows";
import { hideMachines, useMachinesShown } from "./sheet";

const NUMBERS = { fontVariant: ["tabular-nums" as const] };
/** On a wide sheet (a tablet, the unfolded Duo) the list keeps a reading width. */
const MOST_WIDE = 520;
/** A machine the phone can't hear now stands back, as its last figure does on the face. */
const QUIET_OPACITY = 0.6;

type Machine = Omit<ReturnType<typeof useKnownMachines>[number], "id"> & { readonly id: string };
type Connection = ReturnType<typeof useMachines>[number]["connection"];

function Tick(props: { readonly ticked: boolean }) {
  return (
    <View className="w-4 items-center">
      {props.ticked ? (
        <SymbolView
          name="checkmark"
          size={14}
          weight="semibold"
          tintColorClassName="accent-primary"
        />
      ) : null}
    </View>
  );
}

/** A drive: its name, a thin bar filled to what is used, and what is left. */
function DriveRow(props: {
  readonly name: string;
  readonly total: number;
  readonly free: number;
  readonly warnBelow: number;
}) {
  const theme = useDiskTheme();
  const pressure = diskPressure(props.free, props.warnBelow);
  const tone = pressure === "now" ? theme.danger : pressure === "soon" ? theme.warning : null;
  const left = driveLeft(diskBytes(props.free));
  return (
    <View
      className="flex-row items-center gap-2.5"
      accessible
      accessibilityLabel={`${props.name}: ${left}`}
    >
      <AppText className="w-28 text-xs text-foreground-muted" numberOfLines={1}>
        {props.name}
      </AppText>
      <View className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-foreground/12">
        <View
          className={tone === null ? "h-full rounded-full bg-foreground/55" : "h-full rounded-full"}
          style={[
            { width: `${usedShare(props) * 100}%` },
            tone === null ? null : { backgroundColor: tone },
          ]}
        />
      </View>
      <AppText
        className={
          tone === null
            ? "w-20 text-right text-xs text-foreground"
            : "w-20 text-right text-xs font-t3-medium"
        }
        style={[NUMBERS, tone === null ? null : { color: tone }]}
        numberOfLines={1}
      >
        {left}
      </AppText>
    </View>
  );
}

/**
 * A connected machine's drives, as its server lists them; without that list, its own disk as its
 * host resources give it, as Settings › Disk falls back (`disk/DrivePanel.tsx`).
 */
function Drives(props: { readonly environmentId: string }) {
  const known = useDrives(props.environmentId);
  const snapshot = useMachineDisk(props.environmentId);
  const warnBelow = useWarnBelow(props.environmentId, known.warnBelow ?? snapshot?.warnBelow);
  const freeSpace = useFreeSpace(props.environmentId);
  // One Cell per tap, as the home's notice starts one (`disk/DiskPlate.tsx`).
  const [opening, setOpening] = useState(false);
  const drives =
    known.status === "known"
      ? known.drives
      : snapshot
        ? [
            {
              id: STARTUP_DRIVE,
              name: MACHINE_DISK,
              role: "startup" as const,
              total: snapshot.total,
              free: snapshot.free,
            },
          ]
        : [];
  if (drives.length === 0) return null;
  // The cleanup Cell frees the machine's own disk; it reads no other volume.
  const low = drives.some(
    (drive) => drive.role === "startup" && diskPressure(drive.free, warnBelow) !== "calm",
  );
  return (
    <View className="gap-2.5">
      {drives.map((drive) => (
        <DriveRow
          key={drive.id}
          name={drive.name}
          total={drive.total}
          free={drive.free}
          warnBelow={warnBelow}
        />
      ))}
      {low && freeSpace !== null ? (
        <View className="pt-1">
          <Button
            label={FREE_UP_SPACE}
            tone="secondary"
            size="compact"
            loading={opening}
            onPress={() => {
              setOpening(true);
              // The Cell opens under the sheet, which then leaves; a failure is said over it.
              void freeSpace().then((opened) => {
                setOpening(false);
                if (opened) hideMachines();
              });
            }}
          />
        </View>
      ) : null}
    </View>
  );
}

function MachineCard(props: {
  readonly machine: Machine;
  readonly connection: Connection;
  readonly battery: MachineBattery | undefined;
  readonly now: number;
  /** Null with one machine: there is nothing to narrow to. */
  readonly ticked: boolean | null;
  readonly onTick: () => void;
}) {
  const { machine, connection, battery, ticked } = props;
  const { themeAppearance } = useAppearancePreferences();
  const line = machineLine(battery, connection, props.now);
  const lineColour =
    battery === undefined ? null : batteryFaceLook(battery, themeAppearance).numberColour;
  const quiet = connection !== "connected" || battery?.away === true;
  return (
    <View className="gap-3.5 rounded-2xl bg-grouped-card p-4">
      <Pressable
        style={quiet ? { opacity: QUIET_OPACITY } : null}
        disabled={ticked === null}
        onPress={props.onTick}
        accessibilityRole="button"
        accessibilityLabel={line === "" ? machine.label : `${machine.label}, ${line}`}
        accessibilityState={ticked === null ? undefined : { selected: ticked }}
        className="min-h-6 flex-row items-center gap-3 active:opacity-70"
      >
        <SymbolView
          name={ENVIRONMENT_MACHINE_SYMBOLS[machine.kind ?? "desktop"]}
          size={18}
          tintColorClassName="accent-icon"
        />
        <AppText
          className="min-w-0 flex-1 text-base font-t3-medium text-foreground"
          numberOfLines={1}
        >
          {machine.label}
        </AppText>
        {line === "" ? null : (
          <AppText
            className="shrink-0 text-xs text-foreground-muted"
            style={[NUMBERS, lineColour === null ? null : { color: lineColour }]}
            numberOfLines={1}
          >
            {line}
          </AppText>
        )}
        {ticked === null ? null : <Tick ticked={ticked} />}
      </Pressable>
      {connection === "connected" ? <Drives environmentId={machine.id} /> : null}
    </View>
  );
}

function MachinesList() {
  const machines = useKnownMachines();
  const reached = useMachines();
  const batteries = useBatteries();
  const picks = usePicks();
  const now = Date.parse(useMinute());
  const ids = machines.map((machine) => String(machine.id));
  const connectionOf = (id: string) =>
    reached.find((each) => String(each.environmentId) === id)?.connection ?? "offline";
  const listed = inListOrder(
    machines.map((machine) => ({ ...machine, id: String(machine.id) })),
    leadBattery(batteries)?.environmentId ?? null,
    (id) => connectionOf(id) === "connected",
  );
  const picked = inEffect(picks.machines, ids);
  const narrows = machines.length > 1;
  const pick = (id: string | null) =>
    setPicks((current) => ({
      ...current,
      machines: id === null ? [] : toggled(inEffect(current.machines, ids), id, ids),
    }));
  return (
    <ScrollView contentContainerClassName="items-center px-5 pt-7 pb-12">
      <View className="w-full gap-6" style={{ maxWidth: MOST_WIDE }}>
        <AppText className="px-1 text-2xl font-t3-bold text-foreground">{MACHINES}</AppText>
        <View className="gap-2.5">
          {narrows ? (
            <Pressable
              onPress={() => pick(null)}
              accessibilityRole="button"
              accessibilityState={{ selected: picked.length === 0 }}
              className="flex-row items-center rounded-2xl bg-grouped-card px-4 py-3.5 active:opacity-70"
            >
              <AppText className="min-w-0 flex-1 text-sm text-foreground">{ALL_MACHINES}</AppText>
              <Tick ticked={picked.length === 0} />
            </Pressable>
          ) : null}
          {listed.map((machine) => {
            const { id } = machine;
            return (
              <MachineCard
                key={id}
                machine={machine}
                connection={connectionOf(id)}
                battery={batteries.find((battery) => battery.environmentId === id)}
                now={now}
                ticked={narrows ? picked.includes(id) : null}
                onTick={() => pick(id)}
              />
            );
          })}
          {narrows ? (
            <AppText className="px-1 text-xs text-foreground-muted">{MACHINES_NARROW}</AppText>
          ) : null}
        </View>
      </View>
    </ScrollView>
  );
}

/**
 * Every machine, in a sheet the capsule's face opens: iOS's page sheet, which a swipe down
 * closes; Android's full-screen modal, which Back closes.
 */
export function MachinesSheet() {
  const shown = useMachinesShown();
  return (
    <Modal
      visible={shown}
      presentationStyle="pageSheet"
      animationType="slide"
      onRequestClose={hideMachines}
    >
      <View className="flex-1 bg-sheet-solid">
        <MachinesList />
      </View>
    </Modal>
  );
}
