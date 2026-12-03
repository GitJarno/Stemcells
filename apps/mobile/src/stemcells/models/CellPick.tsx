// The phone's pick: Model, Effort and Access on one grid, the agents' marks in a gutter and
// every choice a track or, for effort, a tuner beside it, applied at once, the starred models'
// line first; a wide sheet sets Model beside the rest. T3's session (the sheet's provider) reads
// and writes, favorites too, and its whole catalog stays one tap away.
import { useAtomValue } from "@effect/atom-react";
import * as Haptics from "expo-haptics";
import { useMessages } from "gt-react-native";
import { type Context, type ReactNode, use, useState } from "react";
import { Pressable, ScrollView, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { PICK_FAVORITES } from "../../../../../stemcells/words/pick.ts";
import {
  ANTIGRAVITY_DEFAULT_MODEL,
  AppText,
  canCommitPendingModel,
  ChatGptSharingStatus,
  Chip,
  compareSemverVersions,
  Dialog,
  environmentServerConfigsAtom,
  getProviderOptionCurrentValue,
  groupModelsBySubProvider,
  isReasoningControl,
  type ModelOption,
  type ProviderGroup,
  type ProviderOptionDescriptor,
  ProviderIcon,
  type RuntimeMode,
  SegmentedControl,
  selectableChoices,
  SymbolView,
  type ThreadSettingsSessionProps,
  type ThreadSettingsSessionValue,
} from "../upstream/modelPick";
import { EffortTuner } from "./EffortTuner";
import { pickFavorites } from "./favorites";
import {
  ACCESS_WORDS,
  type FavoriteEntry,
  levelLabel,
  lineup,
  type LineupEntry,
  selectedIn,
} from "./kit";
import { ModelTrack } from "./ModelTrack";
import { PickOffersAccess } from "./pickScope";
import { useSheetFit } from "./pickSheet";

type Select = Extract<ProviderOptionDescriptor, { type: "select" }>;
type Switch = Extract<ProviderOptionDescriptor, { type: "boolean" }>;
interface PickModel {
  readonly slug: string;
  readonly name: string;
  readonly isLegacy: boolean;
  readonly isDefault: boolean;
  readonly option: ModelOption;
}
type Line = ReturnType<typeof linesOf>[number];

/** No segment lit: a value no option has, as when Ultrathink in the prompt owns effort. */
const NONE = "\u0000";
/** The marks' gutter, and the gap before the tracks: every caption and track starts after both. */
const GUTTER = 28;
const GAP = 12;
const INSET = GUTTER + GAP;
/** From this width the sheet sets Model beside Effort and Access: under it, "Supervised" and
 * "Medium" no longer fit their segments (the open Duo's sheet, about 650 points, stays one column). */
const WIDE = 720;

export function CellPick(
  props: ThreadSettingsSessionProps & {
    readonly onClose: () => void;
    readonly session: Context<ThreadSettingsSessionValue | null>;
    /** T3's whole catalog: every version, search, favourites, hiding. */
    readonly catalog: ReactNode;
  },
) {
  const session = use(props.session);
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [width, setWidth] = useState(0);
  const window = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const configs = useAtomValue(environmentServerConfigsAtom);
  const fit = useSheetFit();
  if (!session) return null;
  if (catalogOpen) return <View className="flex-1">{props.catalog}</View>;

  const wide = width >= WIDE;
  const paddingRight = Math.max(20, insets.right + 12);
  const selection = session.displayedModelSelection;
  const lines = session.providerGroups.flatMap((group) =>
    linesOf(group, group.providerKey === selection?.instanceId ? selection.model : null),
  );
  // The mark says which agent a line is; only two of one kind listed need their names.
  const kinds = new Map<string, Set<string>>();
  for (const line of lines) {
    const instances = kinds.get(line.driver ?? "") ?? new Set();
    instances.add(line.group.providerKey);
    kinds.set(line.driver ?? "", instances);
  }
  const captionOf = (line: Line) =>
    line.backend ??
    ((kinds.get(line.driver ?? "")?.size ?? 0) > 1 ? line.group.providerLabel : null);
  const activeLine = lines.find((line) => line.lit !== null);
  const active = activeLine ? selectedIn(activeLine.entries, activeLine.selectedSlug) : null;
  const litModel = activeLine?.models.find((model) => model.slug === activeLine.selectedSlug);
  const favorites = pickFavorites({
    lines: lines.map((line) => ({ agent: line.group.providerLabel, models: line.models })),
    favoriteKeys: session.favoriteKeys,
    loaded: session.favoritesLoaded,
    lit: litModel ?? null,
  });
  const star = favorites.star;
  const litFavorite = favorites.line.find((chip) => chip.key === litModel?.option.key);
  const provider = session.environmentId
    ? (configs
        .get(session.environmentId)
        ?.providers.find((entry) => entry.instanceId === session.providerInstanceId) ?? null)
    : null;

  /** `felt`: a tick for the pick, unless the control picking it ticked already. */
  const choose = (option: ModelOption, felt = true) => {
    if (session.isApplied(option)) return;
    if (!canCommitPendingModel(option, session.providerGroups)) {
      Dialog.alert("Model unavailable", "Set this agent up on the Mac, or pick another model.");
      return;
    }
    if (felt) void Haptics.selectionAsync();
    props.onSelectModel(
      props.restoreSelection
        ? { ...option, selection: props.restoreSelection(option.selection) }
        : option,
    );
  };

  const models = (
    <Section
      title="Model"
      inset
      accessory={
        <View className="flex-row items-center" style={{ gap: 18 }}>
          {star ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                star.starred ? PICK_FAVORITES.unstar(star.name) : PICK_FAVORITES.star(star.name)
              }
              hitSlop={8}
              className="active:opacity-60"
              onPress={() => session.toggleFavorite(star.model.option)}
            >
              <SymbolView
                name={star.starred ? "star.fill" : "star"}
                size={15}
                tintColorClassName={star.starred ? "accent-icon" : "accent-icon-muted"}
                type="monochrome"
              />
            </Pressable>
          ) : null}
          <Pressable
            accessibilityRole="button"
            hitSlop={8}
            className="flex-row items-center gap-0.5 active:opacity-60"
            onPress={() => {
              fit.whole();
              setCatalogOpen(true);
            }}
          >
            <AppText textRole="footnote" className="text-foreground-secondary">
              All models
            </AppText>
            <SymbolView name="chevron.right" size={10} tintColorClassName="accent-icon-muted" />
          </Pressable>
        </View>
      }
    >
      {/* Many agents scroll here; the sheet only fits what shows. */}
      <ScrollView
        style={{ maxHeight: window.height * (wide ? 0.6 : 0.4) }}
        contentContainerStyle={{ gap: 12 }}
        bounces={false}
        showsVerticalScrollIndicator={false}
      >
        {favorites.line.length > 0 ? (
          <FavoritesLine
            chips={favorites.line}
            lit={litFavorite?.key ?? null}
            quiet={activeLine !== undefined && litFavorite === undefined}
            onChoose={choose}
          />
        ) : null}
        {lines.map((line) => (
          <ModelLine
            key={line.key}
            line={line}
            caption={captionOf(line)}
            // The agent this Cell runs stands out; the others wait a step back.
            quiet={activeLine !== undefined && line.group !== activeLine.group}
            onChoose={choose}
          />
        ))}
      </ScrollView>
    </Section>
  );
  const levels =
    active && active.entry.levels.length > 0 ? (
      <EffortTuner
        label="Effort"
        levels={active.entry.levels}
        value={active.level}
        onChange={(id) => {
          const level = active.entry.levels.find((entry) => entry.id === id);
          if (level) choose(level.model.option, false);
        }}
      />
    ) : null;
  const settings = (
    <>
      <OptionSections session={session} levels={levels} inset={!wide} />
      <AccessSection session={session} inset={!wide} />
    </>
  );

  return (
    // Laid out on its own (absolute), so the sheet's height, 0 until it fits, never squeezes it.
    <View
      className="bg-sheet"
      onLayout={(event) => {
        fit.onLayout(event);
        setWidth(event.nativeEvent.layout.width);
      }}
      style={{
        position: "absolute",
        top: 0,
        left: 0,
        right: 0,
        paddingTop: 22,
        paddingBottom: Math.max(insets.bottom, 16),
        paddingLeft: Math.max(20, insets.left + 12),
        paddingRight,
      }}
    >
      {wide ? (
        <View className="flex-row" style={{ gap: 32 }}>
          <View style={{ flex: 1.2 }}>{models}</View>
          <View style={{ flex: 1, gap: 22 }}>{settings}</View>
        </View>
      ) : (
        <View style={{ gap: 22 }}>
          {models}
          {settings}
        </View>
      )}

      <ChatGptSharingStatus provider={provider} />
    </View>
  );
}

/** A caption over its controls, both starting at the tracks' edge when inset past the marks. */
function Section(props: {
  readonly title: string;
  readonly inset: boolean;
  readonly accessory?: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <View style={{ gap: 8 }}>
      <View
        className="flex-row items-center justify-between"
        style={{ minHeight: 26, paddingLeft: props.inset ? INSET : 0 }}
      >
        <AppText textRole="footnote" className="font-t3-medium text-foreground-muted">
          {props.title}
        </AppText>
        {props.accessory ? <View className="flex-row gap-1.5">{props.accessory}</View> : null}
      </View>
      {props.children}
    </View>
  );
}

/** Where a line's mark hangs; a line no pick runs on waits a step back. */
function Gutter(props: { readonly quiet: boolean; readonly children: ReactNode }) {
  return (
    <View
      className="items-center justify-center"
      style={{ width: GUTTER, height: 36, opacity: props.quiet ? 0.45 : 1 }}
    >
      {props.children}
    </View>
  );
}

/** The starred models, first: a star where an agent's mark hangs, each named with its agent. */
function FavoritesLine(props: {
  readonly chips: readonly FavoriteEntry<PickModel>[];
  readonly lit: string | null;
  readonly quiet: boolean;
  readonly onChoose: (option: ModelOption) => void;
}) {
  return (
    <View className="flex-row items-center" style={{ gap: GAP }}>
      <Gutter quiet={props.quiet}>
        <SymbolView name="star.fill" size={18} tintColorClassName="accent-icon" type="monochrome" />
      </Gutter>
      <ModelTrack
        options={props.chips.map((chip) => ({
          value: chip.key,
          label: chip.label,
          accessibilityLabel: `${chip.name}, ${chip.agent}`,
        }))}
        selected={props.lit ?? NONE}
        title={PICK_FAVORITES.line}
        onSelect={(key) => {
          const chip = props.chips.find((candidate) => candidate.key === key);
          if (chip) props.onChoose(chip.model.option);
        }}
      />
    </View>
  );
}

/** One agent's families as one track, its mark in the gutter; a name or note sits on the track's edge. */
function ModelLine(props: {
  readonly line: Line;
  /** Over the track: a backend's name, or the agent's own when another of its kind is listed. */
  readonly caption: string | null;
  readonly quiet: boolean;
  readonly onChoose: (option: ModelOption) => void;
}) {
  const { line } = props;
  return (
    <View style={{ gap: 4 }}>
      {props.caption ? (
        <AppText textRole="label" className="text-foreground-muted" style={{ paddingLeft: INSET }}>
          {props.caption}
        </AppText>
      ) : null}
      <View className="flex-row items-center" style={{ gap: GAP }}>
        <Gutter quiet={props.quiet}>
          <ProviderIcon provider={line.driver} iconUrl={line.iconUrl} size={20} />
        </Gutter>
        {line.entries.length > 0 ? (
          <ModelTrack
            options={line.entries.map((entry) => ({
              value: entry.key,
              label: entry.label,
              accessibilityLabel: `${entry.label}, ${line.group.providerLabel}`,
            }))}
            selected={line.lit?.key ?? NONE}
            title={line.group.providerLabel}
            onSelect={(key) => {
              const entry = line.entries.find((candidate) => candidate.key === key);
              if (entry) props.onChoose(entry.model.option);
            }}
          />
        ) : (
          <View className="flex-1" />
        )}
      </View>
      {line.notes.map((note) => (
        <AppText
          key={note}
          textRole="label"
          className="text-foreground-muted"
          style={{ paddingLeft: INSET }}
        >
          {note}
        </AppText>
      ))}
    </View>
  );
}

/**
 * An agent's lines: its own models, then one per backend it runs models on (fx's), each named.
 * Antigravity's default alias lights the model it stands for; hidden models stay hidden.
 */
function linesOf(group: ProviderGroup, selected: string | null) {
  const first = group.models[0];
  const driver = first?.providerDriver;
  const alias = (option: ModelOption) =>
    driver === "antigravity" && option.selection.model === ANTIGRAVITY_DEFAULT_MODEL;
  const offered = group.models.filter(
    (option) => !alias(option) && (!option.isHidden || option.selection.model === selected),
  );
  const selectedSlug =
    driver === "antigravity" && selected === ANTIGRAVITY_DEFAULT_MODEL
      ? (offered.find((option) => option.isDefault)?.selection.model ?? null)
      : selected;
  const split = group.subProviders?.length
    ? groupModelsBySubProvider(offered, group.subProviders, (option) => option.subtitle)
    : null;
  const parts = [
    { backend: null, options: split ? split.ungrouped : offered },
    ...(split?.groups.map((part) => ({ backend: part.subProvider, options: part.models })) ?? []),
  ];
  const update = updateNote(group);
  return parts
    .map(({ backend, options }) => {
      const reasonOnly = backend?.unavailableReason !== undefined;
      const models: PickModel[] = reasonOnly
        ? []
        : options.map((option) => ({
            slug: option.selection.model,
            name: withoutBackend(option.label, option.subtitle),
            isLegacy: option.isLegacy,
            isDefault: option.isDefault,
            option,
          }));
      const entries: LineupEntry<PickModel>[] = lineup(models, selectedSlug);
      return {
        key: `${group.providerKey}\u0000${backend?.name ?? ""}`,
        group,
        // Older ones too: the Favorites line may hold one.
        models,
        entries,
        selectedSlug,
        lit: selectedIn(entries, selectedSlug)?.entry ?? null,
        driver,
        iconUrl: first?.providerIconUrl,
        backend: backend?.name ?? null,
        notes: [backend?.unavailableReason, backend ? null : update].filter(
          (note): note is string => typeof note === "string",
        ),
      };
    })
    .filter((line) => line.entries.length > 0 || line.notes.length > 0);
}

/** Under the agent's own track, so it needs neither the agent's name nor the models'. */
function updateNote(group: ProviderGroup) {
  const versions = group.updateRequired?.updateRequiredModels?.map((model) => model.minVersion);
  if (!versions?.length) return null;
  const newest = versions.reduce((highest, version) =>
    compareSemverVersions(version, highest) > 0 ? version : highest,
  );
  return `Update to ${newest} for its newest models.`;
}

/** "Anthropic: Opus 5.5" under its backend's name reads "Opus 5.5". */
function withoutBackend(name: string, backend: string) {
  const head = name.slice(0, backend.length);
  const rest = name.slice(backend.length);
  if (!backend || head.toLowerCase() !== backend.toLowerCase() || !/^[\s.:/-]/.test(rest)) {
    return name;
  }
  return rest.replace(/^\s*[.:/-]?\s*/, "") || name;
}

/**
 * Effort: the family's baked levels or the model's own, with its switches (Fast, Ultracode) on
 * the caption's line; then any other choice the model offers, a section each.
 */
function OptionSections(props: {
  readonly session: ThreadSettingsSessionValue;
  readonly levels: ReactNode;
  readonly inset: boolean;
}) {
  const { session } = props;
  const descriptors = session.displayedDescriptors;
  const selects = descriptors.filter((entry): entry is Select => entry.type === "select");
  const switches = descriptors.filter((entry): entry is Switch => entry.type === "boolean");
  const effort = selects.find(isReasoningControl);
  const hasUltracodeSwitch = switches.some((entry) => entry.id === "ultracode");
  const primary = session.promptTraits.primarySelectDescriptor?.id;
  const valueOf = (descriptor: Select) => {
    if (session.promptTraits.ultrathinkPromptControlled && descriptor.id === primary) {
      return "ultrathink";
    }
    const value = getProviderOptionCurrentValue(
      descriptor,
      session.displayedModelSelection,
      session.reportedModelSelection,
    );
    return typeof value === "string" ? value : NONE;
  };
  const apply = (id: string, value: string | boolean) => {
    void Haptics.selectionAsync();
    session.applyOptionChange(id, value);
  };
  const track = (descriptor: Select) => {
    const locked = session.promptTraits.ultrathinkInBodyText && descriptor.id === primary;
    const choices = selectableChoices(descriptor).filter(
      (choice) => !(hasUltracodeSwitch && choice.id === "ultracode"),
    );
    const value = valueOf(descriptor);
    return (
      <View key={descriptor.id} style={{ gap: 6, paddingLeft: props.inset ? INSET : 0 }}>
        {descriptor === effort ? (
          <EffortTuner
            label="Effort"
            levels={choices.map((choice) => ({ id: choice.id, label: levelLabel(choice.label) }))}
            value={choices.some((choice) => choice.id === value) ? value : null}
            locked={locked}
            // The tuner ticks for its own steps.
            onChange={(id) => session.applyOptionChange(descriptor.id, id)}
          />
        ) : (
          <View pointerEvents={locked ? "none" : "auto"} style={{ opacity: locked ? 0.5 : 1 }}>
            <SegmentedControl<string>
              options={choices.map((choice) => ({ value: choice.id, label: choice.label }))}
              selected={value}
              onSelect={(next) => apply(descriptor.id, next)}
            />
          </View>
        )}
        {locked ? (
          <AppText textRole="label" className="text-foreground-muted">
            Ultrathink in your message sets the effort.
          </AppText>
        ) : null}
      </View>
    );
  };
  // Fast first: it is the one most reached for.
  const ordered = [...switches].sort(
    (a, b) => Number(b.id === "fastMode") - Number(a.id === "fastMode"),
  );
  const toggles = ordered.map((descriptor) => (
    <Chip
      key={descriptor.id}
      size="small"
      label={descriptor.id === "fastMode" ? "Fast" : descriptor.label}
      {...(descriptor.id === "fastMode"
        ? { icon: "bolt.circle" as const }
        : descriptor.id === "ultracode"
          ? { icon: "point.3.connected.trianglepath.dotted" as const }
          : {})}
      selected={descriptor.currentValue === true}
      onPress={() => apply(descriptor.id, descriptor.currentValue !== true)}
    />
  ));
  const hasEffort = props.levels !== null || effort !== undefined;
  return (
    <>
      {hasEffort || toggles.length > 0 ? (
        <Section title={hasEffort ? "Effort" : "Options"} inset={props.inset} accessory={toggles}>
          {props.levels ? (
            <View style={{ paddingLeft: props.inset ? INSET : 0 }}>{props.levels}</View>
          ) : null}
          {effort ? track(effort) : null}
        </Section>
      ) : null}
      {selects
        .filter((descriptor) => descriptor !== effort)
        .map((descriptor) => (
          <Section key={descriptor.id} title={descriptor.label} inset={props.inset}>
            {track(descriptor)}
          </Section>
        ))}
    </>
  );
}

/** Access in four words; a mode this agent or a policy refuses leaves the track. */
function AccessSection(props: {
  readonly session: ThreadSettingsSessionValue;
  readonly inset: boolean;
}) {
  const messages = useMessages();
  const { session } = props;
  const offered = use(PickOffersAccess);
  const choices = session.runtimeModeChoices.filter(
    (choice) => choice.disabledReason === undefined || choice.mode === session.runtimeMode,
  );
  if (!offered || choices.length < 2) return null;
  return (
    <Section title="Access" inset={props.inset}>
      <View style={{ paddingLeft: props.inset ? INSET : 0 }}>
        <SegmentedControl<RuntimeMode>
          options={choices.map((choice) => ({
            value: choice.mode,
            label: ACCESS_WORDS[choice.mode] ?? messages(choice.label),
            accessibilityLabel: messages(choice.label),
          }))}
          selected={session.runtimeMode}
          onSelect={(mode) => {
            void Haptics.selectionAsync();
            session.onUpdateRuntimeMode(mode);
          }}
        />
      </View>
    </Section>
  );
}
