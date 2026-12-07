// The capsule's middle face: one door for machine, battery and drives. It shows the battery that
// stops Cells first, among the machines picked when any are; with no battery among them, the
// plain machine symbol. A dot on its corner says a drive runs low. A tap opens the list
// (`MachinesSheet.tsx`).

import { Pressable, View } from "react-native";

import { spokenCharge } from "../../../../../stemcells/words/battery.ts";
import {
  DRIVE_LOW,
  MACHINES,
  MACHINES_HINT,
  machinesPicked,
} from "../../../../../stemcells/words/machines.ts";
import { BatteryFace } from "../battery/BatteryFace";
import { leadBattery } from "../battery/marks";
import { useBatteries } from "../battery/useBatteries";
import { inEffect } from "../home/picks";
import { usePicks } from "../home/usePicks";
import { useDiskTheme } from "../upstream/disk";
import { ENVIRONMENT_MACHINE_SYMBOLS, SymbolView } from "../upstream/home";
import { useKnownMachines } from "./known";
import { showMachines } from "./sheet";
import { useLowDrive } from "./useLowDrive";

/** The dot as wide as on the battery's corner (`battery/BatteryFace.tsx`), here on the symbol's. */
const DOT = 6.4;

/** Its own component, so a charge's every reading redraws this face and not the whole toolbar. */
export function MachinesFace() {
  const machines = useKnownMachines();
  const batteries = useBatteries();
  const picks = usePicks();
  const theme = useDiskTheme();
  const picked = inEffect(
    picks.machines,
    machines.map((machine) => String(machine.id)),
  );
  const low = useLowDrive(picked);
  const narrowed = machines.filter((machine) => picked.includes(String(machine.id)));
  const lead = leadBattery(
    picked.length === 0
      ? batteries
      : batteries.filter((battery) => picked.includes(battery.environmentId)),
  );
  const dot = low === null ? null : low === "now" ? theme.danger : theme.warning;
  const only = narrowed.length === 0 ? null : machinesPicked(narrowed.map((each) => each.label));
  const charge = lead === null ? null : spokenCharge(lead.label, lead, lead.away);
  const says = [only, charge].filter((part) => part !== null).join(". ") || MACHINES;
  return (
    <Pressable
      onPress={showMachines}
      accessibilityRole="button"
      accessibilityLabel={low === null ? says : `${says}. ${DRIVE_LOW}`}
      accessibilityHint={MACHINES_HINT}
      className="h-9 w-8 items-center justify-center"
    >
      {lead !== null ? (
        <BatteryFace battery={lead} dot={dot} picked={narrowed.length > 0} />
      ) : (
        <View>
          <SymbolView
            name={ENVIRONMENT_MACHINE_SYMBOLS[narrowed[0]?.kind ?? "desktop"]}
            size={18}
            tintColorClassName={narrowed.length > 0 ? "accent-primary" : "accent-icon"}
          />
          {dot == null ? null : (
            <View
              className="absolute rounded-full"
              style={{
                width: DOT,
                height: DOT,
                top: -DOT / 2,
                right: -DOT / 2,
                backgroundColor: dot,
              }}
            />
          )}
        </View>
      )}
    </Pressable>
  );
}
