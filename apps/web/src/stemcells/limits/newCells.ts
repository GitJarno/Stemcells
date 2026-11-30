// Where new Cells start, read and changed from a plan: upstream's `defaultModelSelection`
// pointed at another account's instance, model and options kept, between accounts of one
// provider. A Cell already flying stays where it is.
import {
  type InstanceKey,
  type LimitAccount,
  type ModelSelection,
  ProviderInstanceId,
} from "../upstream/limitAccounts";

export interface Environments {
  /** Each environment's selection for new Cells; null where it names none. */
  readonly defaults: ReadonlyMap<string, ModelSelection | null>;
  /** The driver an environment's instance runs, if it has one. */
  readonly driverOf: (environmentId: string, instanceId: string) => string | null;
}

export type NewCells =
  | { readonly kind: "here" }
  | { readonly kind: "use"; readonly environmentId: string; readonly selection: ModelSelection }
  | { readonly kind: "none" };

/**
 * Whether new Cells start on `account`; else the selection that would start them there, on an
 * environment where new Cells start on another account of its provider.
 */
export function newCellsOn(
  account: LimitAccount,
  environments: Environments,
  accountOf: (instance: InstanceKey) => LimitAccount | null,
  instancesOf: (account: LimitAccount) => ReadonlyArray<InstanceKey>,
): NewCells {
  let use: NewCells = { kind: "none" };
  for (const { environmentId } of account.environments) {
    const selection = environments.defaults.get(environmentId) ?? null;
    if (selection === null) continue;
    if (accountOf(`${environmentId}:${selection.instanceId}`)?.key === account.key) {
      return { kind: "here" };
    }
    if (use.kind !== "none") continue;
    if (environments.driverOf(environmentId, selection.instanceId) !== account.driver) continue;
    const instance = instancesOf(account)
      .filter((key) => key.startsWith(`${environmentId}:`))
      .map((key) => key.slice(environmentId.length + 1))[0];
    if (instance !== undefined) {
      const instanceId = ProviderInstanceId.make(instance);
      use = { kind: "use", environmentId, selection: { ...selection, instanceId } };
    }
  }
  return use;
}

/**
 * Where new Cells start, said only where there is a choice: "here" on a plan says nothing until
 * another plan on the board offers to take them.
 */
export function saidNewCells<Plan>(
  on: (plan: Plan) => NewCells,
  plans: ReadonlyArray<Plan>,
): (plan: Plan) => NewCells {
  const choice = plans.some((plan) => on(plan).kind === "use");
  return (plan) => {
    const said = on(plan);
    return said.kind === "here" && !choice ? { kind: "none" } : said;
  };
}
