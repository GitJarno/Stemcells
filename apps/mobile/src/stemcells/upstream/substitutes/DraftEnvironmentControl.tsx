// Replaces `features/threads/DraftEnvironmentControl.tsx` (`substitutes.cjs`): the machine a new
// chat runs on is one of the chips under its headline (`draft/Chip.tsx`), named alone, where
// upstream wrote "on <machine> ›".
import { useGT } from "gt-react-native";
import type { ComponentProps } from "react";

import { EnvironmentMachineSymbol } from "../../../components/EnvironmentMachineSymbol";
import { ConnectionStatusDot } from "../../../features/connection/ConnectionStatusDot";
import type * as Upstream from "../../../features/threads/DraftEnvironmentControl";
import { Chip } from "../../draft/Chip";

export * from "../../../features/threads/DraftEnvironmentControl";

export function DraftEnvironmentControl(
  props: ComponentProps<typeof Upstream.DraftEnvironmentControl>,
) {
  const gt = useGT();
  const disconnected = props.connectionState !== "connected";
  return (
    <Chip
      label={props.label}
      accessibilityLabel={
        disconnected
          ? gt("Choose environment, {label}, Offline", { label: props.label })
          : gt("Choose environment, {label}, Connected", { label: props.label })
      }
      disabled={props.disabled}
      onPress={props.onChooseEnvironment}
      renderIcon={(size) => (
        <EnvironmentMachineSymbol
          kind={props.machineKind}
          size={size}
          tintColorClassName="accent-icon-muted"
        />
      )}
      suffix={disconnected ? <ConnectionStatusDot state="error" pulse={false} size={6} /> : null}
    />
  );
}
