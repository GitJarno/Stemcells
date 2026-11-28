// What the plan ring reads from upstream on the phone: every environment's providers as the
// Usage page reads them (`features/usage/UsageLimitsPooled.tsx`), a provider's name as that page
// writes it, its duration words, and the way to the page.

import { useAtomValue } from "@effect/atom-react";
import type { EnvironmentId, ModelSelection } from "@t3tools/contracts";
import { collectLimitAccounts } from "@t3tools/shared/usageLimits";

import { CLAUDE_DRIVER, planClaudeAccountSave } from "../../features/settings/claude-accounts";
import { PROVIDER_LABEL, usageProviderKind } from "../../features/usage/usageProviders";
import { environmentPresentations } from "../../state/presentation";
import { serverEnvironment } from "../../state/server";
import { useAtomCommand } from "../../state/use-atom-command";
import { newClaudeAccount } from "../../../../web/src/stemcells/login/accounts.ts";

export { formatDuration } from "@t3tools/shared/usageLimitsCopy";
export { useNowMinuteMs } from "../../lib/clock";
export { openSettings } from "../../features/settings/settings-navigation";

export function useLimitPresentations() {
  return useAtomValue(environmentPresentations.presentationsWithProvidersAtom);
}

/** Points an environment's new Cells at `selection`, as upstream's settings save it. */
export function useSetNewCellsSelection() {
  const update = useAtomCommand(serverEnvironment.updateSettings, {
    label: "new Cells' account",
    reportFailure: true,
  });
  return (environmentId: string, selection: ModelSelection) =>
    update({
      environmentId: environmentId as EnvironmentId,
      input: { patch: { defaultModelSelection: selection } },
    });
}

/**
 * Adds a Claude account on the first environment that runs Claude: an instance on a config
 * folder of its own, as upstream's Providers page adds one, for its sign-in to fill. True once
 * the server saved it.
 */
export function useAddClaudeAccount() {
  const presentations = useLimitPresentations();
  const mutate = useAtomCommand(serverEnvironment.mutateProviderInstance, {
    label: "add a Claude account",
    reportFailure: true,
  });
  const target = [...presentations].find(([, presentation]) =>
    presentation.serverConfig?.providers.some((provider) => provider.driver === CLAUDE_DRIVER),
  );
  if (target === undefined) return null;
  const [environmentId, presentation] = target;
  return async () => {
    const settings = presentation.serverConfig?.settings;
    if (settings === undefined) return false;
    const instances = settings.providerInstances;
    const homes = Object.values(instances).flatMap((instance) => {
      const home = (instance.config as { readonly homePath?: unknown } | undefined)?.homePath;
      return typeof home === "string" ? [home] : [];
    });
    const account = newClaudeAccount(new Set(Object.keys(instances)), new Set(homes));
    const plan = planClaudeAccountSave({
      providerInstances: instances,
      policy: presentation.serverConfig?.managedPolicy,
      instanceId: null,
      draft: { name: account.displayName, configDir: account.homePath },
    });
    if ("error" in plan) return false;
    const result = await mutate({
      environmentId,
      input: { patch: {}, providerInstanceMutation: plan.mutation },
    });
    return result._tag === "Success";
  };
}

/** Whether any plan reports a window, read so a view draws again only when that flips. */
export function useHasLimits(): boolean {
  return useAtomValue(environmentPresentations.presentationsWithProvidersAtom, (presentations) =>
    collectLimitAccounts(presentations).some((account) => account.limits.windows.length > 0),
  );
}

/** A provider's name as upstream's Usage page writes it: "Claude Code", "Codex". */
export function providerNameOf(driver: string): string {
  const kind = usageProviderKind(driver);
  return kind === null ? driver : PROVIDER_LABEL[kind];
}
