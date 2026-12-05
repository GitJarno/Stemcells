/**
 * What Settings on the slate reads from upstream: its section list as upstream's sidebar drew
 * it, the sections' names and scopes, and the way back. `pages.contract.test.ts` pins it. Our
 * own pages (Settings › Aski) use upstream's rows and switch, and a setting Aski shows in its
 * reply reads and writes through upstream's scope, as Settings does.
 */
import { useAtomValue } from "@effect/atom-react";
import {
  AuthSettingsWriteScope,
  ClientSettingsSchema,
  EnvironmentId,
  PROVIDER_DISPLAY_NAMES,
  ProviderInstanceId,
  ServerSettings,
  type ServerProvider,
} from "@t3tools/contracts";
import { mFallback } from "gt-react";

import type { SchemaAst } from "../../../../../stemcells/settings/controls.ts";
import type { SettingsCatalog } from "../../../../../stemcells/settings/places.ts";
import {
  filterAvailableSettingsSearchItems,
  revealSettingsSearchTarget,
  SETTINGS_SECTION_LABELS,
  type SettingsPath,
  type SettingsSearchAvailability,
  type SettingsSearchItem,
  type SettingsSearchItemId,
} from "../../components/settings/settingsSearch";
import { m } from "../../i18n/messages";
import { useEnvironment } from "../../state/environments";
import { providersIgnoringCheckedAtAtom } from "../../state/server";
import { useEnvironmentScope } from "../../state/session";
import { NEVER_OFFERED_SETTINGS } from "../pages/settingsPages";
import {
  useHasMcpGatewayEnvironment,
  useHasSecretProvidersEnvironment,
} from "../../components/settings/useAvailableSettingsSearchItems";
import { settingsNavGroups } from "./substitutes/settingsSearch";

export type { ServerSettings } from "@t3tools/contracts";
export { ProviderAuthenticationSection } from "../../components/settings/ProviderAuthenticationSection";
export {
  getProviderStatusKey,
  getProviderSummary,
  PROVIDER_STATUS_STYLES,
} from "../../components/settings/providerStatus";
export { SettingsSidebarNav } from "../../components/settings/SettingsSidebarNav";
export {
  SettingsPageContainer,
  SettingsRow,
  SettingsSection,
} from "../../components/settings/settingsLayout";
export { useNowMinuteMs } from "./needs";
export { Switch } from "../../components/ui/switch";
export { ScopedSwitch } from "../../components/settings/ScopedSwitch";
export { SettingsScopeProvider } from "../../components/settings/SettingsScopeContext";
export {
  useScopedSettings,
  useUpdateScopedSettings,
} from "../../components/settings/useScopedSettings";
export {
  ensureClientSettingsHydrated,
  getClientSettings,
  updateClientSettings,
  useClientSettings,
} from "../../hooks/useSettings";
export { setAppearanceMode, useTheme } from "../../hooks/useTheme";
export {
  Select,
  SelectItem,
  SelectPopup,
  SelectTrigger,
  SelectValue,
} from "../../components/ui/select";
export { Toggle, ToggleGroup } from "../../components/ui/toggle-group";
export { useNavigateToMainApp } from "../../components/sidebar/mainAppLocation";
export type { SettingsPath };
export { revealSettingsSearchTarget };

export type SettingsSection = { readonly to: SettingsPath; readonly label: string };

const sectionsOf = (secrets: boolean, gateway: boolean): ReadonlyArray<SettingsSection> =>
  settingsNavGroups(secrets, gateway)
    .flatMap((group) => group.paths)
    .map((to) => ({ to, label: SETTINGS_SECTION_LABELS[to] }));
const SECTIONS = {
  truetrue: sectionsOf(true, true),
  truefalse: sectionsOf(true, false),
  falsetrue: sectionsOf(false, true),
  falsefalse: sectionsOf(false, false),
};

/** The sections upstream's sidebar lists, in its order, with ours where the substitute places them. */
export function useSettingsSections(): ReadonlyArray<SettingsSection> {
  return SECTIONS[`${useHasSecretProvidersEnvironment()}${useHasMcpGatewayEnvironment()}`];
}

/**
 * Every row upstream's search knows, wherever it's offered: upstream keeps its list to itself, and
 * hands out the rows a machine has. With every place present, that is all of them.
 */
const EVERYWHERE: Required<SettingsSearchAvailability> = {
  localEnvironmentDisabled: false,
  hasCloudPublicConfig: true,
  hasEnvironment: true,
  hasProviderSettingsEnvironment: true,
  canManageLocalBackend: true,
  isWslSettingsRowVisible: true,
  hasThreadAutoSettlement: true,
  managedTunnelActive: true,
  hasPeerLinkHost: true,
  hasFastWorktreeCheckoutEnvironment: true,
  hasAgentFeedbackEnvironment: true,
  hasTextGeneratorsEnvironment: true,
  hasPrimaryEnvironment: true,
  hasSecretProvidersEnvironment: true,
  hasMcpGatewayEnvironment: true,
};
const SETTINGS_SEARCH_ITEMS = filterAvailableSettingsSearchItems(EVERYWHERE);

/** A setting's search anchor and title, as upstream's own rows get them (`useSearchableSetting`). */
export function searchableSetting(id: SettingsSearchItemId): {
  readonly id: string;
  readonly title: string;
} {
  const item = SETTINGS_SEARCH_ITEMS.find((entry) => entry.id === id)!;
  return { id: item.id, title: m(item.title) };
}

/**
 * Settings as a reply's words name it, in English: its pages, the rows its search finds and the
 * providers its Providers page shows. The shared `stemcells/settings/catalog.json` is this,
 * written out (`settingsCatalog.contract.test.ts`), so the phone reads paths the same way.
 */
export function settingsCatalog(): SettingsCatalog {
  const items: ReadonlyArray<SettingsSearchItem> = SETTINGS_SEARCH_ITEMS;
  return {
    pages: Object.entries(SETTINGS_SECTION_LABELS).map(([path, label]) => ({
      path,
      label: mFallback(label),
    })),
    rows: items
      .filter((item) => !NEVER_OFFERED_SETTINGS.has(item.id))
      .map((item) => ({
        id: item.id,
        title: mFallback(item.title),
        page: item.to,
        ...(item.targetId === undefined || item.targetId === item.id
          ? {}
          : { anchor: item.targetId }),
      })),
    providers: Object.entries(PROVIDER_DISPLAY_NAMES).map(([driver, label]) => ({
      driver,
      label: label!,
    })),
  };
}

/** The Providers page's search that opens one driver's own card, on a server or the first. */
export function providerCardSearch(driver: string, environmentId: string | undefined) {
  const instanceId = ProviderInstanceId.make(driver);
  return environmentId === undefined
    ? { instanceId }
    : { environmentId: EnvironmentId.make(environmentId), instanceId };
}

const FIELDS = {
  server: ServerSettings.fields,
  client: ClientSettingsSchema.fields,
} as unknown as Readonly<Record<"server" | "client", Readonly<Record<string, { ast: SchemaAst }>>>>;

/** A setting's schema, on the server or this device, as a card reads its control; null if none. */
export function settingAst(store: "server" | "client", key: string): SchemaAst | null {
  return Object.hasOwn(FIELDS[store], key) ? FIELDS[store][key]!.ast : null;
}

/** A provider's default instance on the chat's machine, as Settings › Providers shows it. */
export function useMachineProvider(environmentId: string, driver: string) {
  const id = EnvironmentId.make(environmentId);
  const providers: ReadonlyArray<ServerProvider> = useAtomValue(providersIgnoringCheckedAtAtom(id));
  const environment = useEnvironment(id);
  const canWrite = useEnvironmentScope(id, AuthSettingsWriteScope);
  return {
    environmentId: id,
    environmentLabel: environment?.label ?? "",
    instanceId: ProviderInstanceId.make(driver),
    // The default instance's id is its driver's.
    provider: providers.find((each) => each.instanceId === driver) ?? null,
    readOnly: !canWrite,
  };
}
