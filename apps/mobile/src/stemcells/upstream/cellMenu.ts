// What a Cell's capsule menu over its chat reads from upstream: the home row's own actions and
// gates, so each does there what it does on the row (`cellMenu.contract.test.ts` pins them). And
// how a bar's menu opens as one, for the Code menu the title row draws on the open Duo
// (`chat/BarGlass.tsx`).

export { Menu } from "../../components/ui/Menu";
export {
  findAppBarMenuItem,
  menuActionsFromAppBarItems,
} from "../../components/ui/menuActionItems";
export { threadCanArchive } from "../../features/home/threadArchive";
export { useThreadListActions } from "../../features/home/useThreadListActions";
export { CustomSnoozeSheet } from "../../features/threads/CustomSnoozeSheet";
export { threadListEnvironmentsAtom } from "../../state/presentation";
export { useCanMoveThreads } from "../../state/threadHandoff";
export { threadCanStartHandoff } from "@t3tools/client-runtime/state/peerLinks";
export {
  canSnooze,
  pickSnoozePreset,
  resolveSnoozePresets,
} from "@t3tools/client-runtime/state/thread-settled";
