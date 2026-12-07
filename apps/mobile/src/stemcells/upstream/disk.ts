import { StackActions, useNavigation } from "@react-navigation/native";
import { scopeProjectRef, scopeThreadRef } from "@t3tools/client-runtime/environment";
import { canCreateProjectInEnvironment } from "@t3tools/client-runtime/operations/projects";
import { findProjectByPath } from "@t3tools/client-runtime/state/projects";
import {
  DEFAULT_PROVIDER_INTERACTION_MODE,
  isProviderAvailable,
  ProjectId,
  ProviderInstanceId,
  resolveEnvironmentMachineKind,
  ThreadId,
  type EnvironmentId,
} from "@t3tools/contracts";
import { createModelSelection } from "@t3tools/shared/model";

import { ENVIRONMENT_MACHINE_SYMBOLS } from "../../components/EnvironmentMachineSymbol";
import { useAppearancePreferences } from "../../features/settings/appearance/AppearancePreferencesProvider";
import { waitForThreadShell } from "../../features/threads/threadForkNavigation";
import {
  submittedThreadParams,
  type NewTaskDraftRouteParams,
} from "../../features/threads/thread-route-state";
import { uuidv4 } from "../../lib/uuid";
import { appAtomRegistry } from "../../state/atom-registry";
import { useServerConfigs, waitForProject } from "../../state/entities";
import { environmentProjects, projectEnvironment } from "../../state/projects";
import { useAtomCommand } from "../../state/use-atom-command";
import {
  createNewTaskDraft,
  setComposerDraftText,
  waitForComposerDraftsLoaded,
} from "../../state/use-composer-drafts";
import {
  useRemoteConnectionStatus,
  useSavedRemoteConnection,
} from "../../state/use-remote-environment-registry";
import { useWorkspaceEnvironments } from "../../state/workspace";
import { openDiskProject, pickReadyDiskModel } from "../../../../../stemcells/disk/project.ts";
import { isAskisInstance } from "./cellInstance";
import { type MachineConnection, machineConnectionOf } from "./machines";
import { buildProjectThreadStartTurnInput } from "./planLaunch";
import { newCellDefaults, readMachine, startCell } from "./plans";

// Settings › Disk, the home's disk plate and a Cell the full disk stopped read each machine's
// free space from its server and open a new Cell in that machine's Disk project; the phone
// measures nothing itself. The plate swipes away as T3's rows do, with their swipe.

export { AppText } from "../../components/ui/AppText";
export { SymbolView } from "../../components/ui/AppSymbol";
export { Button } from "../../components/ui/Button";
export { Menu } from "../../components/ui/Menu";
export * as Dialog from "../../components/ui/Dialog";
export { RowPressable } from "../../components/ui/RowPressable";
export { useNowMinuteMs } from "../../lib/clock";
export { ScreenScrollView } from "../../components/ui/ScreenScrollView";
export { SettingsRow } from "../../features/settings/components/SettingsRow";
export { SettingsScreen } from "../../features/settings/components/SettingsScreen";
export { SettingsSection } from "../../features/settings/components/SettingsSection";
export { SettingsSwitchRow } from "../../features/settings/components/SettingsSwitchRow";
export { openSettings } from "../../features/settings/settings-navigation";
export { ThreadSwipeable } from "../../features/home/thread-swipe-actions";
export { withThreadDismissal } from "../../features/home/thread-dismissal";
export { readEvery, useMachineDisk } from "./machineDisk";

/** Each machine the phone keeps a connection to, how that connection is now, and its icon. */
export function useMachines() {
  const environments = useWorkspaceEnvironments();
  const configs = useServerConfigs();
  return environments
    .filter((environment) => environment.isEnabled)
    .map((environment) => ({
      environmentId: environment.environmentId,
      label: environment.environmentLabel,
      connection:
        environment.connectionState === "connected"
          ? ("connected" as const)
          : environment.connectionState === "connecting" ||
              environment.connectionState === "reconnecting"
            ? ("connecting" as const)
            : ("offline" as const),
      icon: ENVIRONMENT_MACHINE_SYMBOLS[
        resolveEnvironmentMachineKind(configs.get(environment.environmentId) ?? null)
      ],
    }));
}

/** How the phone reaches a machine it keeps a connection to; null for any other. */
export function useMachineConnection(environmentIdText: string | null): MachineConnection | null {
  const saved = useSavedRemoteConnection(environmentIdText as EnvironmentId | null);
  return saved === null ? null : machineConnectionOf(saved);
}

/** Whether the phone draws in dark, and the theme's amber and red, as hex or `rgb()`. */
export function useDiskTheme() {
  const { themeAppearance, themeVariables } = useAppearancePreferences();
  return {
    dark: themeAppearance === "dark",
    warning: themeVariables["--color-warning-foreground"],
    danger: themeVariables["--color-danger-foreground"],
  };
}

/**
 * Starts a new Cell in `environmentId`'s Disk project (made there when the machine has none)
 * with `text` sent immediately, then opens it. Falls back to an unsent draft only when no
 * provider is ready on that machine yet. Null when the machine can't make a project now.
 */
export function useOpenDiskCell(
  environmentIdText: string,
  /** Over the Cells it was opened from, or in Settings' place (`replace`). */
  how: "push" | "replace" = "replace",
): ((text: string) => Promise<boolean>) | null {
  const environmentId = environmentIdText as EnvironmentId;
  const navigation = useNavigation();
  const createProject = useAtomCommand(projectEnvironment.create, { reportFailure: false });
  const writeFile = useAtomCommand(projectEnvironment.writeFile, { reportFailure: false });
  const updateProject = useAtomCommand(projectEnvironment.update, { reportFailure: false });
  const { connectedEnvironments } = useRemoteConnectionStatus();
  const serverConfig = useServerConfigs().get(environmentId);
  const environment = connectedEnvironments.find(
    (candidate) => candidate.environmentId === environmentId,
  );
  const projectsRoot = canCreateProjectInEnvironment(environment?.connectionState)
    ? serverConfig?.newProjectsRoot
    : undefined;
  if (projectsRoot === undefined) return null;
  return async (text) => {
    const project = await openDiskProject(projectsRoot, {
      projectIn: (folder) =>
        findProjectByPath(
          appAtomRegistry
            .get(environmentProjects.projectsAtom)
            .filter((candidate) => candidate.environmentId === environmentId),
          folder,
        ) ?? null,
      create: async (input) => {
        const projectId = ProjectId.make(uuidv4());
        const result = await createProject({
          environmentId,
          input: { projectId, ...input, createWorkspaceRootIfMissing: true },
        });
        return result._tag === "Success" ? projectId : null;
      },
      writeFile: async (input) => (await writeFile({ environmentId, input }))._tag === "Success",
      setIcon: (projectId, faviconPath) =>
        updateProject({ environmentId, input: { projectId, faviconPath } }),
      arrived: (projectId) => waitForProject(scopeProjectRef(environmentId, projectId)),
    });
    if (project === null) return false;
    // On the root stack: opened over the Settings sheet, the Cell takes
    // the sheet's place; from a chat or the home, it goes over them.
    let root = navigation;
    for (let parent = root.getParent(); parent; parent = root.getParent()) root = parent;

    const defaults = newCellDefaults(environmentIdText, String(project.id));
    const providers = (readMachine(environmentIdText).config?.providers ?? []).map((provider) => ({
      instanceId: provider.instanceId,
      ready:
        provider.enabled &&
        isProviderAvailable(provider) &&
        provider.status === "ready" &&
        provider.auth.status !== "unauthenticated" &&
        !isAskisInstance(provider.instanceId),
      models: provider.models,
    }));
    const selection = pickReadyDiskModel(providers, defaults.model, (instanceId, slug) =>
      createModelSelection(ProviderInstanceId.make(instanceId), slug),
    );
    if (selection !== null) {
      const threadId = ThreadId.make(uuidv4());
      const createdAt = new Date().toISOString();
      const input = buildProjectThreadStartTurnInput({
        projectId: project.id,
        projectCwd: project.workspaceRoot,
        threadId,
        commandId: uuidv4(),
        messageId: uuidv4(),
        createdAt,
        text,
        titleText: text,
        uploadedAttachments: [],
        modelSelection: selection,
        runtimeMode: defaults.runtimeMode,
        interactionMode: DEFAULT_PROVIDER_INTERACTION_MODE,
        workspaceMode: "local",
        branch: null,
        worktreePath: null,
        startFromOrigin: false,
        worktreeBranchName: "",
      });
      const started = await startCell(environmentIdText, input);
      if (!started.ok) return false;
      await waitForThreadShell(scopeThreadRef(project.environmentId, threadId));
      const params = submittedThreadParams(String(project.environmentId), String(threadId));
      root.dispatch(
        how === "replace"
          ? StackActions.replace("Thread", params)
          : StackActions.push("Thread", params),
      );
      return true;
    }

    try {
      await waitForComposerDraftsLoaded();
    } catch {
      return false;
    }
    const draftId = createNewTaskDraft({
      environmentId: project.environmentId,
      projectId: project.id,
    });
    setComposerDraftText(draftId, text);
    // A draft is the root's Thread route, as upstream opens one.
    const draft = {
      environmentId: String(project.environmentId),
      projectId: String(project.id),
      draftId,
      title: project.title,
    } satisfies NewTaskDraftRouteParams;
    root.dispatch(
      how === "replace"
        ? StackActions.replace("Thread", { draft })
        : StackActions.push("Thread", { draft }),
    );
    return true;
  };
}
