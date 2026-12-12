// oxlint-disable effecttsgo/node-builtin-import -- A config plugin runs in Expo's prebuild, outside any Effect runtime, and writes the extension's files with node's own.
/**
 * The phone build's notification extension (`app.config.ts` reads this): it opens each push a
 * Mac sealed to this phone (`extension/NotificationService.swift`, with the key code
 * `modules/stemcells-edge/ios/PushSeal.swift` the app uses too), so Apple carries the words
 * without reading them. A Personal Team build has no push, so it gets no extension.
 */
import * as NodeFS from "node:fs";
import * as NodePath from "node:path";

import type { ExpoConfig } from "expo/config";
import { withDangerousMod, withXcodeProject } from "expo/config-plugins";

const TARGET = "StemcellsPushSeal";
const SOURCES = ["NotificationService.swift", "PushSeal.swift"] as const;
const FROM: Readonly<Record<(typeof SOURCES)[number], string>> = {
  "NotificationService.swift": "src/stemcells/push/extension/NotificationService.swift",
  "PushSeal.swift": "modules/stemcells-edge/ios/PushSeal.swift",
};

/** The few calls this makes on the `xcode` package's project, which ships no types. */
interface Project {
  pbxTargetByName(name: string): unknown;
  addTarget(
    name: string,
    type: "app_extension",
    subfolder: string,
    bundleId: string,
  ): {
    readonly uuid: string;
    readonly pbxNativeTarget: { readonly buildConfigurationList: string };
  };
  addBuildPhase(
    files: ReadonlyArray<string>,
    type: string,
    comment: string,
    target: string,
  ): unknown;
  addPbxGroup(files: ReadonlyArray<string>, name: string, path: string): { readonly uuid: string };
  addToPbxGroup(group: string, parent: string): void;
  getFirstProject(): { readonly firstProject: { readonly mainGroup: string } };
  pbxXCConfigurationList(): Record<
    string,
    { readonly buildConfigurations?: ReadonlyArray<{ readonly value: string }> }
  >;
  pbxXCBuildConfigurationSection(): Record<
    string,
    { buildSettings?: Record<string, string | ReadonlyArray<string>> }
  >;
  readonly hash: { readonly project: { readonly objects: Record<string, object | undefined> } };
}

const quoted = (value: string) => `"${value}"`;

const INFO_PLIST = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleDevelopmentRegion</key>
  <string>$(DEVELOPMENT_LANGUAGE)</string>
  <key>CFBundleDisplayName</key>
  <string>${TARGET}</string>
  <key>CFBundleExecutable</key>
  <string>$(EXECUTABLE_NAME)</string>
  <key>CFBundleIdentifier</key>
  <string>$(PRODUCT_BUNDLE_IDENTIFIER)</string>
  <key>CFBundleInfoDictionaryVersion</key>
  <string>6.0</string>
  <key>CFBundleName</key>
  <string>$(PRODUCT_NAME)</string>
  <key>CFBundlePackageType</key>
  <string>$(PRODUCT_BUNDLE_PACKAGE_TYPE)</string>
  <key>CFBundleShortVersionString</key>
  <string>$(MARKETING_VERSION)</string>
  <key>CFBundleVersion</key>
  <string>$(CURRENT_PROJECT_VERSION)</string>
  <key>NSExtension</key>
  <dict>
    <key>NSExtensionPointIdentifier</key>
    <string>com.apple.usernotifications.service</string>
    <key>NSExtensionPrincipalClass</key>
    <string>$(PRODUCT_MODULE_NAME).NotificationService</string>
  </dict>
</dict>
</plist>
`;

const entitlementsOf = (keychainGroup: string) => `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>keychain-access-groups</key>
  <array>
    <string>${keychainGroup}</string>
  </array>
</dict>
</plist>
`;

/** `config` with the extension's files and its target in the iOS project. */
export function withSealedPush(config: ExpoConfig): ExpoConfig {
  if (process.env.T3CODE_IOS_PERSONAL_TEAM === "1") return config;
  const bundleId = config.ios?.bundleIdentifier;
  // The app's own keychain group, so the extension reads the key the app made (`PushSeal.swift`).
  const keychainGroups: unknown = config.ios?.entitlements?.["keychain-access-groups"];
  const keychainGroup = Array.isArray(keychainGroups) ? keychainGroups[0] : undefined;
  if (bundleId === undefined || typeof keychainGroup !== "string") {
    throw new Error(
      "app.config.ts no longer sets the iOS bundle id and keychain group sealed pushes read (stemcells/seams.md).",
    );
  }
  const version = {
    marketing: config.version ?? "1.0.0",
    build: config.ios?.buildNumber ?? "1",
  };

  const withFiles = withDangerousMod(config, [
    "ios",
    (modded) => {
      const { projectRoot, platformProjectRoot } = modded.modRequest;
      const folder = NodePath.join(platformProjectRoot, TARGET);
      NodeFS.mkdirSync(folder, { recursive: true });
      for (const name of SOURCES) {
        NodeFS.copyFileSync(NodePath.join(projectRoot, FROM[name]), NodePath.join(folder, name));
      }
      NodeFS.writeFileSync(NodePath.join(folder, "Info.plist"), INFO_PLIST);
      NodeFS.writeFileSync(
        NodePath.join(folder, `${TARGET}.entitlements`),
        entitlementsOf(keychainGroup),
      );
      return modded;
    },
  ]);

  return withXcodeProject(withFiles, (modded) => {
    const project = modded.modResults as unknown as Project;
    if (project.pbxTargetByName(TARGET) != null) return modded;
    // `addTarget` links the app to the extension only where these sections already stand.
    const objects = project.hash.project.objects;
    objects.PBXTargetDependency ??= {};
    objects.PBXContainerItemProxy ??= {};
    // Makes the target, its product embedded in the app's PlugIns, and the app's dependency on it.
    const target = project.addTarget(TARGET, "app_extension", TARGET, `${bundleId}.push-seal`);
    project.addBuildPhase([...SOURCES], "PBXSourcesBuildPhase", "Sources", target.uuid);
    project.addBuildPhase([], "PBXFrameworksBuildPhase", "Frameworks", target.uuid);
    project.addBuildPhase([], "PBXResourcesBuildPhase", "Resources", target.uuid);
    const group = project.addPbxGroup([...SOURCES], TARGET, TARGET);
    project.addToPbxGroup(group.uuid, project.getFirstProject().firstProject.mainGroup);

    const configurations = project.pbxXCBuildConfigurationSection();
    const list = project.pbxXCConfigurationList()[target.pbxNativeTarget.buildConfigurationList];
    for (const reference of list?.buildConfigurations ?? []) {
      const configuration = configurations[reference.value];
      if (configuration === undefined) continue;
      configuration.buildSettings = {
        ...configuration.buildSettings,
        APPLICATION_EXTENSION_API_ONLY: "YES",
        CODE_SIGN_ENTITLEMENTS: quoted(`${TARGET}/${TARGET}.entitlements`),
        CODE_SIGN_STYLE: "Automatic",
        CURRENT_PROJECT_VERSION: quoted(version.build),
        GENERATE_INFOPLIST_FILE: "NO",
        INFOPLIST_FILE: quoted(`${TARGET}/Info.plist`),
        IPHONEOS_DEPLOYMENT_TARGET: "18.0",
        MARKETING_VERSION: quoted(version.marketing),
        SDKROOT: "iphoneos",
        SWIFT_VERSION: "5.0",
        TARGETED_DEVICE_FAMILY: quoted("1,2"),
      };
    }
    return modded;
  });
}
