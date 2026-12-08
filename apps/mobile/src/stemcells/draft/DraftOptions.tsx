// The options under a new chat's headline, as chips (`Chip.tsx`): where it runs, its checkout and
// branch, and a casual chat. Upstream builds its workspace controls after its hero, so the screen
// hands them over with the hero's content (`withDraftWorkspace`). T3's draft hands control here
// (`features/threads/NewTaskDraftScreen.tsx`, `stemcells/seams.md`).

import { createContext, type ReactNode, use } from "react";
import { View } from "react-native";
import Animated from "react-native-reanimated";

import { ChipRow } from "./Chip";
import { useStageParts } from "./stageParts";

const Workspace = createContext<ReactNode>(null);

/** The draft's content, drawn with its checkout and branch controls for its options to take. */
export function withDraftWorkspace<A extends unknown[]>(
  content: (...args: A) => ReactNode,
  controls: ReactNode,
): (...args: A) => ReactNode {
  return (...args) => <Workspace value={controls}>{content(...args)}</Workspace>;
}

export function DraftOptions(props: {
  readonly environment: ReactNode;
  /** Whether the draft's checkout and branch are among them. */
  readonly workspace?: boolean;
  /** The project's picker: a line over the chips while the keyboard hides the headline naming it. */
  readonly project?: ReactNode;
  readonly children?: ReactNode;
}) {
  const controls = use(Workspace);
  const parts = useStageParts();
  const workspace = props.workspace === true ? controls : null;
  return (
    <Animated.View
      className="w-full items-center"
      onLayout={(event) =>
        parts?.placeChips(event.nativeEvent.layout.y, event.nativeEvent.layout.height)
      }
      style={parts?.chips}
    >
      {/* Over the chips and out of their flow, so it comes and goes with no chip moving. */}
      {props.project === undefined || parts === null ? null : (
        <Animated.View
          className="absolute inset-x-0 bottom-full items-center pb-1"
          onLayout={(event) => parts.placeProject(event.nativeEvent.layout.height)}
          pointerEvents={parts.typing ? "box-none" : "none"}
          style={parts.project}
        >
          <ChipRow>{props.project}</ChipRow>
        </Animated.View>
      )}
      <ChipRow>
        {props.environment}
        {/* Upstream pads its row of controls; the chips keep one gap. */}
        {workspace === null || workspace === undefined ? null : (
          <View className="-mx-2">{workspace}</View>
        )}
        {props.children}
      </ChipRow>
    </Animated.View>
  );
}
