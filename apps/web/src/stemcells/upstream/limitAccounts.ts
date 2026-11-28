/**
 * The plans upstream's Usage page shows, the plan each provider instance signs in with, and what
 * the chats are doing on each: the pure half of `limits.ts`, which the phone shares
 * (`apps/mobile/src/stemcells/limits/kit.ts`). `limits.contract.test.ts` pins it.
 */
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { type ModelSelection, ProviderInstanceId } from "@t3tools/contracts";
import {
  collectLimitAccounts,
  type LimitAccount,
  type LimitPresentations,
  paceOf,
} from "@t3tools/shared/usageLimits";

export type { LimitAccount, LimitPresentations };
export { paceOf, ProviderInstanceId };
export type { ModelSelection };
export type LimitWindow = LimitAccount["limits"]["windows"][number];

/** A provider instance on an environment, as `environmentId:instanceId`. */
export type InstanceKey = string;

/** What the chats are doing on each instance. */
export interface ChatWork {
  /** Chats working now, per instance. */
  readonly working: ReadonlyMap<InstanceKey, number>;
  /** The instance of the chat the person wrote to last; null before any. */
  readonly lastWritten: InstanceKey | null;
}

interface Login {
  readonly driver: string;
  readonly email?: string | undefined;
  readonly workspaceId?: string | undefined;
  readonly usageLimits?: { readonly credentialFingerprint?: string | undefined } | undefined;
}

/**
 * A login as upstream's private `accountKeyResolver` keys the accounts it merges: driver and
 * email, else the credential's fingerprint, then its workspace; one seen in several workspaces
 * with none named has no key. `limits.contract.test.ts` holds this to `collectLimitAccounts`.
 */
function loginResolver(logins: Iterable<Login>): (login: Login) => string | null {
  const keyOf = (login: Login) => {
    const email = login.email?.trim().toLowerCase();
    if (email) return `${login.driver}:${email}`;
    const fingerprint = login.usageLimits?.credentialFingerprint;
    return fingerprint ? `${login.driver}:credential:${fingerprint}` : null;
  };
  const workspaces = new Map<string, Set<string>>();
  for (const login of logins) {
    const key = keyOf(login);
    if (key && login.workspaceId) {
      workspaces.set(key, (workspaces.get(key) ?? new Set()).add(login.workspaceId));
    }
  }
  return (login) => {
    const key = keyOf(login);
    if (!key) return null;
    if (login.workspaceId) return `${key}:${login.workspaceId}`;
    const known = workspaces.get(key);
    if (!known) return key;
    return known.size === 1 ? `${key}:${[...known][0]}` : null;
  };
}

/**
 * Aski's instance (`aski/setup.ts`, kept here as a string: the phone reads this file and can't
 * load Aski's persona) rides its folder's account: it lends that plan its limits, never its name.
 */
const ASKI_INSTANCE_ID = "aski";

function withoutAskisName(presentations: LimitPresentations): LimitPresentations {
  return new Map(
    [...presentations].map(([environmentId, presentation]) => {
      const providers = presentation.serverConfig?.providers;
      if (!providers?.some((provider) => provider.instanceId === ASKI_INSTANCE_ID)) {
        return [environmentId, presentation] as const;
      }
      return [
        environmentId,
        {
          ...presentation,
          serverConfig: {
            ...presentation.serverConfig!,
            providers: providers.map((provider) =>
              provider.instanceId === ASKI_INSTANCE_ID
                ? { ...provider, displayName: undefined }
                : provider,
            ),
          },
        },
      ] as const;
    }),
  );
}

/** An enabled account no plan stands for: signed out, so it reports no limits. */
export interface SignedOutAccount {
  readonly key: InstanceKey;
  readonly environmentId: string;
  readonly instanceId: string;
  readonly driver: LimitAccount["driver"];
  readonly displayName: string | null;
}

/** Every enabled instance signed out of its account, Aski's aside (it rides another's folder). */
export function signedOutOf(presentations: LimitPresentations): ReadonlyArray<SignedOutAccount> {
  return [...presentations].flatMap(([environmentId, presentation]) =>
    (presentation.serverConfig?.providers ?? [])
      .filter(
        (provider) =>
          provider.enabled &&
          provider.instanceId !== ASKI_INSTANCE_ID &&
          provider.auth.status === "unauthenticated",
      )
      .map((provider) => ({
        key: `${environmentId}:${provider.instanceId}`,
        environmentId,
        instanceId: provider.instanceId,
        driver: provider.driver,
        displayName: provider.displayName?.trim() || null,
      })),
  );
}

/** The accounts upstream's Usage page shows, and the account each instance signs in with. */
export function limitAccountsOf(shown: LimitPresentations): {
  readonly accounts: ReadonlyArray<LimitAccount>;
  readonly accountOf: (instance: InstanceKey) => LimitAccount | null;
  /** The instances signed in to an account a Cell can run on: never Aski's. */
  readonly instancesOf: (account: LimitAccount) => ReadonlyArray<InstanceKey>;
} {
  const presentations = withoutAskisName(shown);
  const accounts = collectLimitAccounts(presentations);
  // Every login by the key upstream gives the account it is merged into: an
  // instance's `environmentId:instanceId`, a hub account's source and id.
  const logins = [...presentations].flatMap(([environmentId, presentation]) => [
    ...(presentation.serverConfig?.providers ?? [])
      .filter((provider) => provider.enabled)
      .map((provider) => ({
        key: `${environmentId}:${provider.instanceId}`,
        login: {
          driver: provider.driver,
          email: provider.auth.email,
          workspaceId: provider.auth.workspaceId,
          usageLimits: provider.usageLimits,
        } satisfies Login,
      })),
    ...(presentation.serverConfig?.usageLimitSources ?? []).flatMap((source) =>
      source.accounts.map((account) => ({
        key: `${source.id}:${account.id}${account.workspaceId ? `:${account.workspaceId}` : ""}`,
        login: account satisfies Login,
      })),
    ),
  ]);
  const resolve = loginResolver(logins.map(({ login }) => login));
  const loginOf = new Map(logins.map(({ key, login }) => [key, resolve(login) ?? key]));
  const byLogin = new Map(
    accounts.flatMap((account) => {
      const login = loginOf.get(account.key);
      return login === undefined ? [] : [[login, account] as const];
    }),
  );
  const accountOf = (instance: InstanceKey) => {
    const login = loginOf.get(instance);
    return login === undefined ? null : (byLogin.get(login) ?? null);
  };
  const instances = [...presentations].flatMap(([environmentId, presentation]) =>
    (presentation.serverConfig?.providers ?? [])
      .filter((provider) => provider.enabled)
      .map((provider) => `${environmentId}:${provider.instanceId}`),
  );
  return {
    accounts,
    accountOf,
    instancesOf: (account) =>
      instances.filter(
        (key) => !key.endsWith(`:${ASKI_INSTANCE_ID}`) && accountOf(key)?.key === account.key,
      ),
  };
}

/** What new Cells start on, per environment, as upstream's settings say, and its instances' drivers. */
export function newCellsSettingsOf(
  presentations: ReadonlyMap<
    string,
    {
      readonly serverConfig: {
        readonly providers: ReadonlyArray<{ readonly instanceId: string; readonly driver: string }>;
        readonly settings?:
          | { readonly defaultModelSelection?: ModelSelection | null | undefined }
          | undefined;
      } | null;
    }
  >,
): {
  readonly defaults: ReadonlyMap<string, ModelSelection | null>;
  readonly driverOf: (environmentId: string, instanceId: string) => string | null;
} {
  return {
    defaults: new Map(
      [...presentations].map(([environmentId, presentation]) => [
        environmentId,
        presentation.serverConfig?.settings?.defaultModelSelection ?? null,
      ]),
    ),
    driverOf: (environmentId, instanceId) =>
      presentations
        .get(environmentId)
        ?.serverConfig?.providers.find((provider) => provider.instanceId === instanceId)?.driver ??
      null,
  };
}

/** The instance a chat runs on: the one its run reports, else the one it was started with. */
export const instanceOfShell = (shell: EnvironmentThreadShell): InstanceKey =>
  `${shell.environmentId}:${shell.runtime?.providerInstanceId ?? shell.providerInstanceId}`;

/** What the chats are doing on each instance; `isWorking` reads a chat's status as the app shows it. */
export function chatWorkOf(
  shells: ReadonlyArray<EnvironmentThreadShell>,
  isWorking: (shell: EnvironmentThreadShell) => boolean,
): ChatWork {
  const working = new Map<InstanceKey, number>();
  let lastWritten: { instance: InstanceKey; at: string } | null = null;
  for (const shell of shells) {
    if (shell.archivedAt !== null) continue;
    const instance = instanceOfShell(shell);
    if (isWorking(shell)) {
      working.set(instance, (working.get(instance) ?? 0) + 1);
    }
    const at = shell.latestUserMessageAt;
    if (at !== null && (lastWritten === null || at > lastWritten.at)) {
      lastWritten = { instance, at };
    }
  }
  return { working, lastWritten: lastWritten?.instance ?? null };
}
