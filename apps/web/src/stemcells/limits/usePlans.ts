import {
  type InstanceKey,
  limitAccountsOf,
  type LimitPresentations,
  useChatWork,
} from "../upstream/limits";
import { providerLook } from "../upstream/rail";
import { type PlanReading, readPlan, readPlans, ringPlan } from "./plans";
import { renewalsByAccount } from "./renewal";
import { useRenewals } from "./useRenewals";

/** Every plan on these environments, the one the ring shows, and each instance's. */
export function usePlans(presentations: LimitPresentations, now: number) {
  const work = useChatWork();
  const renewals = useRenewals(now);
  const { accounts, accountOf, instancesOf } = limitAccountsOf(presentations);
  const plans = readPlans(
    accounts,
    accountOf,
    work,
    (driver) => providerLook(driver).name,
    now,
    renewalsByAccount(renewals, accountOf),
  );
  const lastWritten = work.lastWritten === null ? null : accountOf(work.lastWritten);
  /** The plan an instance (`environmentId:instanceId`) is signed in to; null when none reports. */
  const planOf = (instance: string) => {
    const account = accountOf(instance);
    return account === null
      ? null
      : (plans.find((plan) => plan.account.key === account.key) ?? null);
  };
  return { plans, ring: ringPlan(plans, lastWritten), planOf, accountOf, instancesOf };
}

/**
 * One instance's plan, for a ring that stands in every pane: it reads no chats, so it counts no
 * Cells at work and a streaming chat doesn't draw it again. Null when none reports.
 */
export function planOfInstance(
  presentations: LimitPresentations,
  instance: InstanceKey | null,
  now: number,
): PlanReading | null {
  const account = instance === null ? null : limitAccountsOf(presentations).accountOf(instance);
  return account === null ? null : readPlan(account, 0, providerLook(account.driver).name, now);
}
