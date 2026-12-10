/**
 * Upstream's "Privacy policy" row covers usage data Stemcells never sends: search skips it, and
 * it is drawn `hidden` (`privacyRow.browser.test.tsx` proves it takes no space and no focus).
 */
import { describe, expect, it } from "vite-plus/test";

import labsSettingsPanel from "../../../components/settings/LabsSettingsPanel.tsx?raw";
import settingsPanels from "../../../components/settings/SettingsPanels.tsx?raw";
import * as Upstream from "../../../components/settings/settingsSearch";
import { STEMCELLS_SETTINGS_LABELS } from "../../pages/settingsPages";
import {
  filterAvailableSettingsSearchItems,
  settingsNavGroups,
  searchSettings,
} from "./settingsSearch";

describe("Settings never offers upstream's privacy row", () => {
  const ids = (items: ReadonlyArray<{ readonly id: string }>) => items.map((item) => item.id);
  const everywhere = {
    hasCloudPublicConfig: true,
    hasEnvironment: true,
    hasProviderSettingsEnvironment: true,
    hasMacProviderSettingsEnvironment: true,
    canManageLocalBackend: true,
    isWslSettingsRowVisible: true,
    hasThreadAutoSettlement: true,
    managedTunnelActive: true,
  };

  it("search and the command palette skip it, where upstream's find it", () => {
    for (const query of ["privacy policy", "telemetry", "usage data"]) {
      expect(ids(Upstream.searchSettings(query)), query).toContain("privacy-policy");
      expect(ids(searchSettings(query)), query).not.toContain("privacy-policy");
    }
    expect(ids(Upstream.filterAvailableSettingsSearchItems(everywhere))).toContain(
      "privacy-policy",
    );
    expect(ids(filterAvailableSettingsSearchItems(everywhere))).not.toContain("privacy-policy");
    expect(filterAvailableSettingsSearchItems(everywhere).length).toBeGreaterThan(20);
  });

  it("its row spreads the props the substitute hides (privacyRow.browser.test.tsx)", () => {
    expect(settingsPanels).toMatch(/const setting = useSearchableSetting\(\);/);
    expect(settingsPanels).toMatch(/<SettingsRow\s*\{\.\.\.setting\("privacy-policy"\)\}/);
  });

  it("hides upstream's Labs pop-out windows row in favor of Stemcells' native windows", () => {
    expect(ids(Upstream.filterAvailableSettingsSearchItems(everywhere))).toContain(
      "thread-popout-windows",
    );
    expect(ids(filterAvailableSettingsSearchItems(everywhere))).not.toContain(
      "thread-popout-windows",
    );
    expect(ids(searchSettings("pop-out"))).not.toContain("thread-popout-windows");
    expect(labsSettingsPanel).toMatch(/\{\.\.\.searchableSetting\("thread-popout-windows"\)\}/);
  });
});

describe("Settings lists our pages in upstream's groups", () => {
  // Upstream's sidebar lists only what its groups name, and once took a path of ours for a
  // page of its own: each of our pages stands in the list once, beside all of upstream's.
  it("every page of ours, once, and every page of upstream's", () => {
    const listed = settingsNavGroups(true, true).flatMap((group) => group.paths);
    for (const path of Object.keys(STEMCELLS_SETTINGS_LABELS)) {
      expect(
        listed.filter((page) => page === path),
        path,
      ).toHaveLength(1);
    }
    for (const path of Upstream.settingsNavGroups(true, true).flatMap((group) => group.paths)) {
      expect(listed, path).toContain(path);
    }
    expect(settingsNavGroups(false, false).map((group) => group.heading)).toEqual(
      Upstream.settingsNavGroups(false, false).map((group) => group.heading),
    );
  });
});
