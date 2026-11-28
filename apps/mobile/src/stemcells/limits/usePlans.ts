import { resolveThreadListV2Status, useThreadShellsSelected } from "../upstream/cells";
import { providerNameOf, useLimitPresentations } from "../upstream/limits";
import {
  type ChatWork,
  chatWorkOf,
  instanceOfShell,
  limitAccountsOf,
  newCellsOn,
  newCellsSettingsOf,
  type PlanReading,
  readPlans,
  renewalsByAccount,
  ringPlan,
  signedOutOf,
} from "./kit";
import { useRenewals } from "./renewals";
import { workKey, workOfKey } from "./work";

/** A chat works as upstream's list says it does, as the Mac's ring counts it. */
function useChatWork(): ChatWork {
  return workOfKey(
    useThreadShellsSelected((shells) =>
      workKey(chatWorkOf(shells, (shell) => resolveThreadListV2Status(shell) === "working")),
    ),
  );
}

/**
 * Every plan on the phone's environments and the one the ring shows, as the Mac's `usePlans`: the
 * fleet's on the home, and in a chat that Cell's own, once its instance reports one.
 */
export function usePlans(now: number, threadId: string | null = null) {
  const work = useChatWork();
  const cellInstance = useThreadShellsSelected((shells) => {
    if (threadId === null) return null;
    const shell = shells.find((each) => String(each.id) === threadId);
    return shell === undefined ? null : instanceOfShell(shell);
  });
  const presentations = useLimitPresentations();
  const renewals = useRenewals();
  const { accounts, accountOf, instancesOf } = limitAccountsOf(presentations);
  const plans = readPlans(
    accounts,
    accountOf,
    work,
    providerNameOf,
    now,
    renewalsByAccount(renewals, accountOf),
  );
  const lastWritten = work.lastWritten === null ? null : accountOf(work.lastWritten);
  const own = cellInstance === null ? null : accountOf(cellInstance);
  const cellPlan =
    own === null ? null : (plans.find((plan) => plan.account.key === own.key) ?? null);
  const newCellsSettings = newCellsSettingsOf(presentations);
  return {
    plans,
    ring: cellPlan ?? ringPlan(plans, lastWritten),
    /** Whether new Cells start on a plan, else how they would (`newCells.ts`). */
    newCellsOf: (plan: PlanReading) =>
      newCellsOn(plan.account, newCellsSettings, accountOf, instancesOf),
    signedOut: signedOutOf(presentations),
  };
}
