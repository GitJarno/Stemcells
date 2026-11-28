/**
 * When each Claude plan renews, from its machines' `GET /api/stemcells/plans/renewals`: plain
 * TypeScript the phone shares (`limits/kit.ts`).
 */
import type { InstanceKey, LimitAccount } from "../upstream/limitAccounts";

/** `GET /api/stemcells/plans/renewals`, as a machine sends it. */
export interface RenewalsAnswer {
  readonly renewals: ReadonlyArray<{ readonly instanceId: string; readonly renewsAt: string }>;
}

/** How often a machine's renewals are asked for: a date moves once a month. */
export const RENEWALS_GAP_MS = 5 * 60_000;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "Renews Dec 29", on the person's own calendar; none once it has passed. */
export function renewalWords(at: number, now: number): string | null {
  if (!Number.isFinite(at) || at <= now) return null;
  const date = new Date(at);
  return `Renews ${MONTHS[date.getMonth()]} ${date.getDate()}`;
}

/** A machine's answer as `environmentId:instanceId` → when it renews, epoch ms. */
export function renewalsByInstance(
  environmentId: string,
  answer: RenewalsAnswer,
): ReadonlyMap<InstanceKey, number> {
  return new Map(
    answer.renewals.flatMap(({ instanceId, renewsAt }) => {
      const at = Date.parse(renewsAt);
      return Number.isFinite(at) ? [[`${environmentId}:${instanceId}`, at] as const] : [];
    }),
  );
}

/**
 * Each plan's next renewal by its account's key, through the instances signed in to it, Aski's
 * among them (it rides the default folder's account). Two answers for one account: the sooner.
 */
export function renewalsByAccount(
  renewals: ReadonlyMap<InstanceKey, number>,
  accountOf: (instance: InstanceKey) => LimitAccount | null,
): ReadonlyMap<string, number> {
  const byAccount = new Map<string, number>();
  for (const [instance, at] of renewals) {
    const account = accountOf(instance);
    if (account === null) continue;
    const known = byAccount.get(account.key);
    if (known === undefined || at < known) byAccount.set(account.key, at);
  }
  return byAccount;
}
