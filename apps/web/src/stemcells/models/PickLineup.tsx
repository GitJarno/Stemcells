// The pick's Model section: one line per agent, its mark in the gutter and its models by family as
// one track (`PickTrack.tsx`), under a line of the starred models; the effort column and footer T3
// hands the picker stack under it as the Effort and Access sections. It takes T3's model list's
// place and props, so the trigger, popup, keyboard shortcuts, model writes and favorites stay T3's.
import { useAtomValue } from "@effect/atom-react";
import { useNavigate } from "@tanstack/react-router";
import { useMessages } from "gt-react";
import { PlusIcon, SearchIcon, StarIcon } from "lucide-react";
import {
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  type RefObject,
  use,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

import { PICK_FAVORITES } from "../../../../../stemcells/words/pick.ts";
import {
  ANTIGRAVITY_DEFAULT_MODEL,
  compareSemverVersions,
  type EnvironmentId,
  getDisplayModelName,
  getProviderStatusMessage,
  hasProviderSetup,
  hasRuntimeModelCatalog,
  InlineButton,
  isCommandPaletteOpen,
  isProviderInstancePickerReady,
  isProviderInstancePickerVisible,
  type ModelEsque,
  modelPickerJumpIndexFromCommand,
  primaryServerKeybindingsAtom,
  type ProviderDriverKind,
  ProviderInstanceIcon,
  type ProviderInstanceEntry,
  type ProviderInstanceId,
  rankModelPickerSearch,
  registerModelPickerContent,
  resolveModelPickerSelectedModel,
  resolveSelectableModel,
  type ResolvedKeybindingsConfig,
  resolveShortcutCommand,
  SharedTooltipTrigger,
  shouldShowInstanceBadge,
  useEnvironmentModelPreferences,
  useOwnerWindow,
  useProviderWorkspaceSnapshotRefresh,
  useToggleEnvironmentModelFavorite,
} from "../upstream/modelPick";
import {
  Button,
  cn,
  Menu,
  MenuGroup,
  MenuGroupLabel,
  MenuItem,
  MenuPopup,
  MenuTrigger,
} from "../upstream/ui";
import { EffortTuner } from "./EffortTuner";
import {
  everyVersion,
  type FavoriteEntry,
  favoritesLine,
  lineup,
  type LineupEntry,
  selectedIn,
} from "./lineup";
import { conciseModelName } from "./names";
import { PickSection } from "./PickSection";
import { PickLevels, PickSlots } from "./pickSlots";
import { PickTrack, usePickFold } from "./PickTrack";

/** T3's model list's props (`ModelPickerContent`), which the pick takes in its place. */
export interface PickLineupProps {
  readonly environmentId: EnvironmentId | null;
  readonly workspaceCwd?: string | null;
  readonly activeInstanceId: ProviderInstanceId;
  readonly model: string;
  readonly selectedModels?: ReadonlyArray<{ instanceId: ProviderInstanceId; model: string }>;
  readonly onToggleModel?: (instanceId: ProviderInstanceId, model: string) => void;
  readonly lockedProvider: ProviderDriverKind | null;
  readonly lockedContinuationGroupKey?: string | null;
  readonly instanceEntries: ReadonlyArray<ProviderInstanceEntry>;
  readonly keybindings?: ResolvedKeybindingsConfig;
  readonly modelOptionsByInstance: ReadonlyMap<ProviderInstanceId, ReadonlyArray<ModelEsque>>;
  readonly terminalOpen?: boolean;
  readonly onRequestClose?: () => void;
  readonly onOpenProviderSetup?: (instanceId: ProviderInstanceId) => void;
  readonly onAddProvider?: () => void;
  readonly getModelDisabledReason?: (
    instanceId: ProviderInstanceId,
    model: string,
  ) => string | null;
  readonly onInstanceModelChange: (instanceId: ProviderInstanceId, model: string) => void;
  readonly searchInputRef: RefObject<HTMLInputElement | null>;
  readonly docked?: boolean;
  readonly onFocusEffort?: () => void;
  readonly listFooter?: ReactNode;
}

interface Line {
  readonly key: string;
  readonly entry: ProviderInstanceEntry;
  /** A backend the agent runs models on (fx's), named before them; null for the agent's own. */
  readonly backend: {
    readonly name: string;
    readonly unavailableReason?: string | undefined;
  } | null;
  readonly chips: readonly LineupEntry<ModelEsque>[];
  /** Why the whole line can't be picked (another agent's thread); null when it can. */
  readonly locked: string | null;
  readonly needsSetup: boolean;
  readonly badge: boolean;
  /** Under the agent's own track: the version its newest models need. */
  readonly update: string | null;
}

/** A model the Favorites line can hold, with the agent it runs on. */
type Starred = ModelEsque & { readonly entry: ProviderInstanceEntry };
type Favorite = FavoriteEntry<Starred>;

/** A segment of an agent's track, drawn as T3's segmented toggles are, so every row reads alike. */
const SEGMENT =
  "relative flex h-6 min-w-0 cursor-pointer items-center justify-center gap-1.5 rounded-md px-2 text-xs text-muted-foreground outline-none transition-colors hover:bg-background/55 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset disabled:cursor-not-allowed disabled:opacity-50 aria-pressed:bg-background aria-pressed:text-foreground aria-pressed:shadow-xs/10 dark:hover:bg-input/32 dark:aria-pressed:bg-input/72";

const pickKey = (instanceId: ProviderInstanceId, slug: string) => `${instanceId}\u0000${slug}`;

export function PickLineup(props: PickLineupProps) {
  const { searchInputRef } = props;
  const view = useOwnerWindow();
  const messages = useMessages();
  const navigate = useNavigate();
  const slots = use(PickSlots);
  const serverKeybindings = useAtomValue(primaryServerKeybindingsAtom);
  const { favorites } = useEnvironmentModelPreferences(props.environmentId);
  const toggleFavorite = useToggleEnvironmentModelFavorite(props.environmentId);
  const [query, setQuery] = useState("");
  const linesRef = useRef<HTMLDivElement>(null);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- tells T3's global shortcuts the picker is open, as its list does
  useLayoutEffect(() => registerModelPickerContent(view.document), [view]);
  useProviderWorkspaceSnapshotRefresh({
    environmentId: props.environmentId,
    gitCwd: props.workspaceCwd ?? null,
    instanceId: props.activeInstanceId,
  });

  const resolve = (instanceId: ProviderInstanceId, model: string) => {
    const entry = props.instanceEntries.find((candidate) => candidate.instanceId === instanceId);
    return (
      resolveModelPickerSelectedModel({
        driverKind: entry?.driverKind,
        model,
        options: props.modelOptionsByInstance.get(instanceId) ?? [],
      })?.slug ?? model
    );
  };
  // Every pick lights, several when a send goes to several models.
  const picks = (
    props.selectedModels ?? [{ instanceId: props.activeInstanceId, model: props.model }]
  ).map((pick) => ({ instanceId: pick.instanceId, slug: resolve(pick.instanceId, pick.model) }));
  const picked = new Set(picks.map((pick) => pickKey(pick.instanceId, pick.slug)));
  const activeSlug = resolve(props.activeInstanceId, props.model);
  const searching = query.trim().length > 0;
  const matchesLock = (entry: ProviderInstanceEntry) =>
    props.lockedProvider === null ||
    (entry.driverKind === props.lockedProvider &&
      (!props.lockedContinuationGroupKey ||
        entry.continuationGroupKey === props.lockedContinuationGroupKey));
  const lockOf = (entry: ProviderInstanceEntry) =>
    matchesLock(entry)
      ? null
      : `${entry.displayName} is unavailable in this Cell. Start a new Cell to switch agents.`;
  const offered = (entry: ProviderInstanceEntry, option: ModelEsque) => {
    if (entry.driverKind === "antigravity" && option.slug === ANTIGRAVITY_DEFAULT_MODEL)
      return false;
    if (isProviderInstancePickerReady(entry)) return true;
    // A thread's own model stays visible while its agent recovers, as T3's list keeps it.
    return (
      entry.enabled &&
      hasRuntimeModelCatalog(entry.driverKind) &&
      entry.instanceId === props.activeInstanceId &&
      option.slug === activeSlug &&
      option.isUnavailable === true
    );
  };
  const visible = props.instanceEntries.filter(isProviderInstancePickerVisible);
  // Named as a person reads them, a backend's prefix dropped ("Anthropic: Claude Opus 5.5").
  const modelsOf = (entry: ProviderInstanceEntry) =>
    (props.modelOptionsByInstance.get(entry.instanceId) ?? [])
      .filter((option) => offered(entry, option))
      .map((option) => ({ ...option, name: getDisplayModelName(option) }));

  // A search ranks every model, older ones too, and lights each family-and-version it hits.
  const hits = searching
    ? rankModelPickerSearch(
        visible.flatMap((entry) => modelsOf(entry).map((model) => ({ entry, model }))),
        query,
        ({ entry, model }) => ({
          name: model.name,
          slug: model.slug,
          shortName: conciseModelName(model.name),
          ...(model.subProvider ? { subProvider: model.subProvider } : {}),
          driverKind: entry.driverKind,
          providerDisplayName: entry.displayName,
        }),
      )
    : [];
  const hitRank = new Map(
    hits.map((hit, rank) => [pickKey(hit.entry.instanceId, hit.model.slug), rank]),
  );
  const rankOf = (entry: ProviderInstanceEntry, chip: LineupEntry<ModelEsque>) =>
    Math.min(
      ...chip.models.map(
        (model) => hitRank.get(pickKey(entry.instanceId, model.slug)) ?? Number.POSITIVE_INFINITY,
      ),
    );

  const lines: Line[] = visible.flatMap((entry): Line[] => {
    const options = props.modelOptionsByInstance.get(entry.instanceId) ?? [];
    const models = modelsOf(entry);
    const slugs = picks.filter((pick) => pick.instanceId === entry.instanceId).map((p) => p.slug);
    const needsSetup =
      !searching &&
      props.onOpenProviderSetup !== undefined &&
      entry.enabled &&
      entry.status !== "disabled" &&
      hasProviderSetup(entry.snapshot) &&
      (!isProviderInstancePickerReady(entry) ||
        !entry.installed ||
        entry.snapshot.auth.status === "unauthenticated" ||
        !options.some((option) => !option.isUnavailable));
    const locked = lockOf(entry);
    const badge = shouldShowInstanceBadge(entry, props.instanceEntries);
    // An agent that runs models on several backends lines each up apart, as T3's list headed them.
    const backends = entry.snapshot.subProviders ?? [];
    const named = new Set(backends.map((backend) => backend.name));
    const groups = [
      {
        backend: null,
        models: models.filter((model) => !model.subProvider || !named.has(model.subProvider)),
      },
      ...backends.map((backend) => ({
        backend,
        models: models.filter((model) => model.subProvider === backend.name),
      })),
    ];
    return groups.flatMap((group, index): Line[] => {
      const chips = searching
        ? everyVersion(group.models, slugs)
            .filter((chip) => Number.isFinite(rankOf(entry, chip)))
            .sort((a, b) => rankOf(entry, a) - rankOf(entry, b))
        : lineup(group.models, slugs);
      const setupHere = needsSetup && index === 0;
      const reasonOnly = group.backend?.unavailableReason !== undefined && !searching;
      if (chips.length === 0 && !setupHere && !reasonOnly) return [];
      return [
        {
          key: `${entry.instanceId}\u0000${group.backend?.name ?? ""}`,
          entry,
          backend: group.backend,
          chips,
          locked,
          needsSetup: setupHere,
          badge,
          update:
            index === 0 && !searching ? updateNote(entry.snapshot.updateRequiredModels) : null,
        },
      ];
    });
  });
  if (searching) {
    const best = (line: Line) => Math.min(...line.chips.map((chip) => rankOf(line.entry, chip)));
    lines.sort((a, b) => best(a) - best(b));
  }
  // The mark says which agent a line is; only two of one kind listed need their names.
  const kinds = new Map<string, Set<ProviderInstanceId>>();
  for (const line of lines) {
    const instances = kinds.get(line.entry.driverKind) ?? new Set();
    instances.add(line.entry.instanceId);
    kinds.set(line.entry.driverKind, instances);
  }
  const captionOf = (line: Line) =>
    line.backend?.name ??
    ((kinds.get(line.entry.driverKind)?.size ?? 0) > 1 ? line.entry.displayName : null);

  // The starred models stand first, from what the agents' lines offer; a search lists them all.
  const catalog = visible.flatMap((entry) =>
    modelsOf(entry).map((model) => ({
      key: pickKey(entry.instanceId, model.slug),
      agent: entry.displayName,
      model: { ...model, entry },
    })),
  );
  const starred = new Set(favorites.map((favorite) => pickKey(favorite.provider, favorite.model)));
  const favoriteChips = searching ? [] : favoritesLine(starred, catalog);
  const litModel =
    props.environmentId === null
      ? undefined
      : catalog.find((each) => each.key === pickKey(props.activeInstanceId, activeSlug));

  const pick = (instanceId: ProviderInstanceId, slug: string, additive: boolean) => {
    if (props.getModelDisabledReason?.(instanceId, slug)) return;
    const entry = props.instanceEntries.find((candidate) => candidate.instanceId === instanceId);
    const options = props.modelOptionsByInstance.get(instanceId);
    if (!entry || !options) return;
    const resolved = resolveSelectableModel(entry.driverKind, slug, options);
    if (!resolved) return;
    if (additive && props.onToggleModel) props.onToggleModel(instanceId, resolved);
    else props.onInstanceModelChange(instanceId, resolved);
  };

  const chipsIn = (root: Element | null | undefined) => [
    ...(root?.querySelectorAll<HTMLButtonElement>("[data-pick-model]:not(:disabled)") ?? []),
  ];
  const focusChip = (chip: HTMLButtonElement | undefined) => {
    chip?.focus({ preventScroll: true });
    chip?.scrollIntoView({ block: "nearest" });
  };
  const litOrFirst = (root: Element | null | undefined) => {
    const all = chipsIn(root);
    return all.find((chip) => chip.getAttribute("aria-pressed") === "true") ?? all[0];
  };
  const lineElements = () => [...(linesRef.current?.querySelectorAll("[data-pick-line]") ?? [])];
  /** Arrows move among the chips: along a line, or to the nearest chip in the next line. */
  const moveAmongChips = (event: KeyboardEvent<HTMLDivElement>) => {
    const all = chipsIn(linesRef.current);
    const current = all.indexOf(event.target as HTMLButtonElement);
    if (current < 0) return;
    const from = all[current]!;
    let next: HTMLButtonElement | undefined;
    if (event.key === "ArrowLeft") next = all[current - 1];
    else if (event.key === "ArrowRight") next = all[current + 1];
    else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      const lines = lineElements();
      const line = from.closest("[data-pick-line]");
      const target = lines[lines.indexOf(line!) + (event.key === "ArrowDown" ? 1 : -1)];
      if (!target) {
        event.preventDefault();
        if (event.key === "ArrowUp") searchInputRef.current?.focus();
        else props.onFocusEffort?.();
        return;
      }
      const x = from.getBoundingClientRect().left;
      next = chipsIn(target)
        .map((chip) => ({ chip, distance: Math.abs(chip.getBoundingClientRect().left - x) }))
        .sort((a, b) => a.distance - b.distance)[0]?.chip;
    } else return;
    event.preventDefault();
    event.stopPropagation();
    focusChip(next);
  };

  // T3's picker shortcuts: the numbers pick the nth model in reading order, and the provider
  // steps move to the next or previous agent's line.
  const onWindowKeyDown = useEffectEvent((event: globalThis.KeyboardEvent) => {
    if (event.defaultPrevented || event.repeat || event.isComposing || event.keyCode === 229) {
      return;
    }
    if (isCommandPaletteOpen(view)) return;
    const command = resolveShortcutCommand(event, props.keybindings ?? serverKeybindings, {
      platform: navigator.platform,
      context: {
        terminalFocus: false,
        terminalOpen: props.terminalOpen ?? false,
        modelPickerOpen: true,
      },
    });
    if (command === "modelPicker.previousProvider" || command === "modelPicker.nextProvider") {
      event.preventDefault();
      event.stopPropagation();
      const lines = lineElements().filter((line) => chipsIn(line).length > 0);
      if (lines.length === 0) return;
      const focused = view.document.activeElement?.closest("[data-pick-line]");
      const from = lines.findIndex((line) =>
        focused ? line === focused : line.querySelector('[aria-pressed="true"]'),
      );
      const step = command === "modelPicker.nextProvider" ? 1 : -1;
      focusChip(litOrFirst(lines[(Math.max(from, 0) + step + lines.length) % lines.length]));
      return;
    }
    const index = modelPickerJumpIndexFromCommand(command ?? "");
    if (index === null) return;
    event.preventDefault();
    event.stopPropagation();
    chipsIn(linesRef.current)[index]?.click();
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- listens on the window for T3's picker shortcuts while the pick is open, as its list did
  useEffect(() => {
    const listener = (event: globalThis.KeyboardEvent) => onWindowKeyDown(event);
    view.addEventListener("keydown", listener, true);
    return () => view.removeEventListener("keydown", listener, true);
  }, [view]);

  const activeLine = lines.find(
    (line) =>
      line.entry.instanceId === props.activeInstanceId &&
      line.chips.some((chip) => chip.models.some((model) => model.slug === activeSlug)),
  );
  const active = activeLine ? selectedIn(activeLine.chips, activeSlug) : null;
  // The agent a pick runs stands out; the others' marks wait a step back.
  const running = new Set(picks.map((pick) => pick.instanceId));
  const lit = (line: Line, chip: LineupEntry<ModelEsque>) =>
    chip.models.some((model) => picked.has(pickKey(line.entry.instanceId, model.slug)));
  const tabStop =
    lines.flatMap((line) => line.chips.filter((chip) => lit(line, chip)))[0] ?? lines[0]?.chips[0];

  const levels =
    active && active.entry.levels.length > 0 && activeLine ? (
      <EffortTuner
        label="Effort"
        levels={active.entry.levels}
        value={active.level}
        onChange={(id) => {
          const level = active.entry.levels.find((candidate) => candidate.id === id);
          if (level) pick(activeLine.entry.instanceId, level.model.slug, false);
        }}
      />
    ) : null;

  return (
    <div
      data-model-picker-content="true"
      className={cn(
        "flex w-screen max-w-104 flex-col",
        // A narrow window's docked popup takes the width it has: no track sizes it.
        props.docked && "max-sm:w-[calc(var(--available-width)-2px)] max-sm:max-w-none",
      )}
    >
      <div className="flex shrink-0 items-center gap-2 border-b border-border/70 px-3">
        <SearchIcon aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
        <input
          ref={searchInputRef}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Find a model"
          aria-label="Find a model"
          className="h-9 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground/72"
          onKeyDown={(event) => {
            // An input method's Enter commits its text, not a model.
            if (event.nativeEvent.isComposing || event.keyCode === 229) return;
            if (event.key === "ArrowDown") {
              event.preventDefault();
              focusChip(litOrFirst(linesRef.current));
            } else if (event.key === "Enter" && searching) {
              event.preventDefault();
              chipsIn(linesRef.current)[0]?.click();
            } else if (
              event.key === "ArrowRight" &&
              props.onFocusEffort &&
              event.currentTarget.selectionStart === query.length
            ) {
              event.preventDefault();
              props.onFocusEffort();
            }
          }}
        />
      </div>
      <PickSection
        title="Model"
        gutter
        accessory={
          litModel || props.onAddProvider ? (
            <div className="flex items-center gap-0.5">
              {litModel ? (
                <StarButton
                  model={conciseModelName(litModel.model.name)}
                  starred={starred.has(litModel.key)}
                  onToggle={() =>
                    void toggleFavorite(litModel.model.entry.instanceId, litModel.model.slug)
                  }
                />
              ) : null}
              {props.onAddProvider ? <AddProviderButton onAdd={props.onAddProvider} /> : null}
            </div>
          ) : null
        }
      >
        <div
          ref={linesRef}
          className="flex max-h-72 min-h-0 flex-col gap-1.5 overflow-y-auto overscroll-contain"
          onKeyDown={moveAmongChips}
        >
          {favoriteChips.length > 0 ? (
            <FavoritesLine
              chips={favoriteChips}
              lit={(chip) => picked.has(chip.key)}
              disabledReason={(chip) =>
                lockOf(chip.model.entry) ??
                props.getModelDisabledReason?.(chip.model.entry.instanceId, chip.model.slug) ??
                null
              }
              onPick={(chip, event) =>
                pick(chip.model.entry.instanceId, chip.model.slug, event.shiftKey)
              }
            />
          ) : null}
          {lines.map((line) => (
            <PickLine
              key={line.key}
              line={line}
              caption={captionOf(line)}
              quiet={!running.has(line.entry.instanceId)}
              searching={searching}
              lit={(chip) => lit(line, chip)}
              tabStop={tabStop}
              disabledReason={(slug) =>
                line.locked ?? props.getModelDisabledReason?.(line.entry.instanceId, slug) ?? null
              }
              onPick={(slug, event) => pick(line.entry.instanceId, slug, event.shiftKey)}
              onSetup={() => {
                props.onRequestClose?.();
                props.onOpenProviderSetup?.(line.entry.instanceId);
              }}
              onProviderSettings={() => {
                props.onRequestClose?.();
                void navigate({ to: "/settings/providers" });
              }}
              setupMessage={getProviderStatusMessage(line.entry.snapshot, messages)}
            />
          ))}
          {lines.length === 0 ? (
            <p className="ps-7 py-1 text-muted-foreground text-xs">
              {searching ? "No model by that name" : "No agent is ready"}
            </p>
          ) : null}
        </div>
      </PickSection>
      {/* T3's picker hands focus to the picked level here, else to the first switch. */}
      <div data-model-picker-effort className="flex flex-col pb-2.5">
        {/* T3's composer docks the effort column (the pick's Effort section), which takes the levels. */}
        {slots?.effort ? (
          <PickLevels value={levels}>{slots.effort}</PickLevels>
        ) : levels ? (
          <PickSection title="Effort">{levels}</PickSection>
        ) : null}
        {props.listFooter}
        {slots?.footer}
      </div>
    </div>
  );
}

/** The models a folded track holds back, in a menu under its round "+N". */
function MoreModels<Chip extends { readonly key: string; readonly label: string }>(props: {
  readonly rest: readonly Chip[];
  /** Over the menu: the agent's name, or the line's. */
  readonly title: string;
  readonly label: string;
  readonly disabled: (chip: Chip) => boolean;
  readonly onPick: (chip: Chip, event: MouseEvent) => void;
}) {
  return (
    <Menu>
      <MenuTrigger
        render={
          <button
            type="button"
            // The arrows reach it as they do the segments.
            data-pick-model
            tabIndex={-1}
            aria-label={props.label}
            className="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-full bg-input/40 text-muted-foreground text-xs tabular-nums outline-none transition-colors hover:bg-input/70 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset data-popup-open:bg-input/70 data-popup-open:text-foreground"
          />
        }
      >
        +{props.rest.length}
      </MenuTrigger>
      <MenuPopup align="end">
        <MenuGroup>
          <MenuGroupLabel>{props.title}</MenuGroupLabel>
          {props.rest.map((chip) => (
            <MenuItem
              key={chip.key}
              disabled={props.disabled(chip)}
              onClick={(event) => props.onPick(chip, event)}
            >
              {chip.label}
            </MenuItem>
          ))}
        </MenuGroup>
      </MenuPopup>
    </Menu>
  );
}

/** "Update to 2.1.321 for its newest models.": under its agent's track, so it names neither. */
function updateNote(models: ReadonlyArray<{ readonly minVersion: string }> | undefined) {
  if (!models?.length) return null;
  const newest = models
    .map((model) => model.minVersion)
    .reduce((highest, version) =>
      compareSemverVersions(version, highest) > 0 ? version : highest,
    );
  return `Update to ${newest} for its newest models.`;
}

/** Where a line's mark hangs; a line whose agent no pick runs waits a step back. */
function Gutter(props: { readonly quiet: boolean; readonly children: ReactNode }) {
  return (
    <span
      className={cn(
        "flex w-5 shrink-0 justify-center transition-opacity",
        props.quiet && "opacity-45",
      )}
    >
      {props.children}
    </span>
  );
}

/** Every name in a segment's type, for the track to measure unseen. */
function trackWords(
  chips: readonly { readonly key: string; readonly label: string; readonly model: ModelEsque }[],
) {
  return chips.map((chip) => (
    <span key={chip.key} className="flex items-center gap-1.5 whitespace-nowrap px-2 text-xs">
      {chip.label}
      {chip.model.badge === "new" ? <span className="size-1.5" /> : null}
    </span>
  ));
}

/** A model on a track, lit while picked; a model that can't be picked says why on hover. */
function Segment(props: {
  readonly label: string;
  /** The model and its agent, as a screen reader names it: "Opus, Claude". */
  readonly name: string;
  readonly model: ModelEsque;
  readonly lit: boolean;
  readonly tabStop: boolean;
  /** Equal segments; a search's hits keep their own widths. */
  readonly grow: boolean;
  readonly disabledReason: string | null;
  readonly onPick: (event: MouseEvent) => void;
}) {
  const unavailable = props.model.isUnavailable === true;
  const button = (
    <button
      type="button"
      data-pick-model
      aria-pressed={props.lit}
      aria-label={`${props.name}${unavailable ? ", unavailable" : ""}`}
      tabIndex={props.tabStop ? 0 : -1}
      disabled={props.disabledReason !== null}
      className={cn(
        SEGMENT,
        props.grow && "flex-1",
        unavailable && "line-through decoration-muted-foreground/60",
      )}
      onClick={props.onPick}
    >
      <span data-pick-word className="truncate">
        {props.label}
      </span>
      {props.model.badge === "new" ? (
        <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-update" />
      ) : null}
    </button>
  );
  return props.disabledReason === null ? (
    button
  ) : (
    <SharedTooltipTrigger
      render={<span className={cn("flex min-w-0", props.grow && "flex-1")} />}
      label={props.disabledReason}
    >
      {button}
    </SharedTooltipTrigger>
  );
}

/** Opens upstream's add-provider dialog straight from the pick. */
function AddProviderButton(props: { readonly onAdd: () => void }) {
  return (
    <SharedTooltipTrigger
      render={
        <Button
          size="icon-xs"
          variant="ghost-muted"
          aria-label="Add provider"
          onClick={props.onAdd}
        >
          <PlusIcon aria-hidden="true" className="size-3.5" />
        </Button>
      }
      label="Add provider"
    />
  );
}

/** Stars the lit model, or unstars it; filled while it's a favorite. */
function StarButton(props: {
  readonly model: string;
  readonly starred: boolean;
  readonly onToggle: () => void;
}) {
  const label = props.starred
    ? PICK_FAVORITES.unstar(props.model)
    : PICK_FAVORITES.star(props.model);
  return (
    <SharedTooltipTrigger
      render={
        <Button size="icon-xs" variant="ghost-muted" aria-label={label} onClick={props.onToggle}>
          <StarIcon
            aria-hidden="true"
            className={cn("size-3.5", props.starred && "fill-current text-foreground")}
          />
        </Button>
      }
      label={label}
    />
  );
}

/** The starred models, first: a star where an agent's mark hangs, each named with its agent. */
function FavoritesLine(props: {
  readonly chips: readonly Favorite[];
  readonly lit: (chip: Favorite) => boolean;
  readonly disabledReason: (chip: Favorite) => string | null;
  readonly onPick: (chip: Favorite, event: MouseEvent) => void;
}) {
  const fold = usePickFold(props.chips, props.chips.findIndex(props.lit), false);
  return (
    <div
      data-pick-line
      role="group"
      aria-label={PICK_FAVORITES.line}
      className="flex items-center gap-2"
    >
      <Gutter quiet={!props.chips.some(props.lit)}>
        <StarIcon aria-hidden="true" className="size-3.5 fill-current text-foreground" />
      </Gutter>
      <PickTrack
        rowRef={fold.rowRef}
        wordsRef={fold.wordsRef}
        wrap={false}
        words={trackWords(props.chips)}
        more={
          fold.rest.length > 0 ? (
            <MoreModels
              rest={fold.rest}
              title={PICK_FAVORITES.line}
              label={PICK_FAVORITES.more(fold.rest.length)}
              disabled={(chip) => props.disabledReason(chip) !== null}
              onPick={props.onPick}
            />
          ) : null
        }
      >
        {fold.shown.map((chip) => (
          <Segment
            key={chip.key}
            label={chip.label}
            name={`${chip.name}, ${chip.agent}`}
            model={chip.model}
            lit={props.lit(chip)}
            tabStop={false}
            grow
            disabledReason={props.disabledReason(chip)}
            onPick={(event) => props.onPick(chip, event)}
          />
        ))}
      </PickTrack>
    </div>
  );
}

/** One agent's line: its mark in the gutter, its families as one track; notes start at the track. */
function PickLine(props: {
  readonly line: Line;
  /** Over the track: a backend's name, or the agent's own when another of its kind is listed. */
  readonly caption: string | null;
  readonly quiet: boolean;
  readonly searching: boolean;
  readonly lit: (chip: LineupEntry<ModelEsque>) => boolean;
  readonly tabStop: LineupEntry<ModelEsque> | undefined;
  readonly disabledReason: (slug: string) => string | null;
  readonly onPick: (slug: string, event: MouseEvent) => void;
  readonly onSetup: () => void;
  readonly onProviderSettings: () => void;
  readonly setupMessage: string;
}) {
  const { line } = props;
  const note = "ps-7 text-muted-foreground text-xs leading-snug";
  const fold = usePickFold(line.chips, line.chips.findIndex(props.lit), props.searching);
  return (
    <div
      data-pick-line
      role="group"
      aria-label={
        line.backend ? `${line.entry.displayName}, ${line.backend.name}` : line.entry.displayName
      }
      className={cn("flex flex-col gap-1", line.locked && "opacity-60")}
    >
      {props.caption ? <span className={note}>{props.caption}</span> : null}
      <div className="flex items-center gap-2">
        <Gutter quiet={props.quiet}>
          <ProviderInstanceIcon
            driverKind={line.entry.driverKind}
            displayName={line.entry.displayName}
            accentColor={line.entry.accentColor}
            acpRegistryAgentId={line.entry.acpRegistryAgentId}
            acpRegistryIconUrl={line.entry.acpRegistryIconUrl}
            showBadge={line.badge}
            className="size-4"
            iconClassName="size-4"
            indicatorBackground="var(--popover)"
            badgeClassName="right-[-0.125rem] bottom-[-0.125rem] h-3 min-w-3 px-0.5 text-5xs"
          />
        </Gutter>
        {line.chips.length > 0 ? (
          // A search's hits keep their own widths and wrap.
          <PickTrack
            rowRef={fold.rowRef}
            wordsRef={fold.wordsRef}
            wrap={props.searching}
            words={trackWords(line.chips)}
            more={
              fold.rest.length > 0 ? (
                <MoreModels
                  rest={fold.rest}
                  title={line.entry.displayName}
                  label={`${fold.rest.length} more ${line.entry.displayName} models`}
                  disabled={(chip) => props.disabledReason(chip.model.slug) !== null}
                  onPick={(chip, event) => props.onPick(chip.model.slug, event)}
                />
              ) : null
            }
          >
            {fold.shown.map((chip) => (
              <Segment
                key={chip.key}
                label={chip.label}
                name={`${chip.label}, ${line.entry.displayName}`}
                model={chip.model}
                lit={props.lit(chip)}
                tabStop={chip === props.tabStop}
                grow={!props.searching}
                disabledReason={props.disabledReason(chip.model.slug)}
                onPick={(event) => props.onPick(chip.model.slug, event)}
              />
            ))}
          </PickTrack>
        ) : (
          <span className="min-h-7 flex-1 content-center text-muted-foreground text-xs">
            {line.backend?.unavailableReason ?? null}
          </span>
        )}
      </div>
      {line.update ? (
        <p className={note}>
          {line.update}{" "}
          <InlineButton onClick={props.onProviderSettings}>Provider settings</InlineButton>
        </p>
      ) : null}
      {line.needsSetup ? (
        <span className={cn(note, "flex items-center gap-2")}>
          <span className="line-clamp-2">{props.setupMessage}</span>
          <InlineButton onClick={props.onSetup}>Set up</InlineButton>
        </span>
      ) : null}
    </div>
  );
}
