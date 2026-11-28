import { useNavigation } from "@react-navigation/native";
import { useState } from "react";
import { Modal, Pressable, ScrollView, View } from "react-native";
import Svg, { Path } from "react-native-svg";

import {
  CONTEXT,
  CONTEXT_TIDIES,
  contextFull,
  THIS_CELL,
} from "../../../../../stemcells/words/machines.ts";
import { useIsAskiChat } from "../aski/useAskiChat";
import { ERROR, NEEDS_YOU } from "../tokens";
import { AppText, useThreadShellsSelected } from "../upstream/cells";
import { useContextWindow } from "../upstream/context";
import { SymbolView } from "../upstream/home";
import {
  formatDuration,
  openSettings,
  providerNameOf,
  useAddClaudeAccount,
  useNowMinuteMs,
  useSetNewCellsSelection,
} from "../upstream/limits";
import {
  bindingOf,
  boardOrder,
  type NewCells,
  PACE_LEGEND,
  paceMark,
  path,
  type PlanReading,
  type PlanRow,
  type PlanTone,
  planMeta,
  ringFigure,
  type SignedOutAccount,
  SIZE,
  standingOf,
  towardCompaction,
  windowWhen,
} from "./kit";
import { Dial, useInkOf, useInnerOf } from "./PlanRing";
import { hidePlans, usePlansCell, usePlansShown } from "./sheet";
import { usePlans } from "./usePlans";
import { clockOf } from "./work";

const CELL = path("awake");
const NUMBERS = { fontVariant: ["tabular-nums" as const] };
/** On a wide sheet (a tablet, the unfolded Duo) the card keeps a reading width. */
const MOST_WIDE = 520;

interface Clocks {
  readonly now: number;
  readonly clock: (at: number) => string;
}

/** Whether new Cells start on a plan, and how to start them there. */
interface NewCellsOf {
  readonly on: (plan: PlanReading) => NewCells;
  readonly use: (change: Extract<NewCells, { kind: "use" }>) => void;
}

/** Amber when short, red when out, else nothing: the ink's say. */
const toneInk = (tone: PlanTone) =>
  tone === "out" ? { color: ERROR } : tone === "short" ? { color: NEEDS_YOU } : null;

/** A window: its name, when it resets or runs out, and the percent used over its bar. */
function Row(props: { readonly row: PlanRow; readonly ink: string; readonly clocks: Clocks }) {
  const { label, reading } = props.row;
  const { now, clock } = props.clocks;
  const used = 100 - reading.left;
  const even = reading.evenLeft === null ? null : 100 - reading.evenLeft;
  const when = windowWhen(reading, now, clock, formatDuration);
  return (
    <View
      className="gap-2"
      accessible
      accessibilityLabel={`${label}: ${used}% used${when === "" ? "" : `, ${when}`}`}
    >
      <View className="flex-row items-baseline gap-2">
        <AppText className="text-sm text-foreground">{label}</AppText>
        <AppText
          className="min-w-0 flex-1 text-xs text-foreground-muted"
          style={[NUMBERS, reading.runsOutAt === null ? null : { color: NEEDS_YOU }]}
          numberOfLines={1}
        >
          {when}
        </AppText>
        <AppText
          className="text-sm font-t3-bold text-foreground"
          style={[NUMBERS, reading.tone === "out" ? { color: ERROR } : null]}
        >
          {used}%
        </AppText>
      </View>
      <View className="h-1.5 justify-center">
        <View className="absolute inset-0 rounded-full bg-foreground/12" />
        {used > 0 ? (
          <View
            className="absolute inset-y-0 left-0 rounded-full"
            style={{ width: `${used}%`, backgroundColor: props.ink }}
          />
        ) : null}
        {even !== null && even > 0 && even < 100 ? (
          // Where an even pace would have the bar by now.
          <View
            className="absolute -top-[3px] -bottom-[3px] w-0.5 rounded-full bg-foreground/75"
            style={{ left: `${even}%`, marginLeft: -1 }}
          />
        ) : null}
      </View>
    </View>
  );
}

/**
 * A plan's Cell in its provider's colour, its name, and beside it, muted, its tier when that
 * isn't the name and when it renews.
 */
function Name(props: { readonly plan: PlanReading; readonly large?: boolean }) {
  const { plan, large = false } = props;
  const meta = planMeta(plan);
  const inkOf = useInkOf();
  const glyph = large ? 14 : 12;
  return (
    <View className="min-w-0 flex-row items-center gap-2">
      <Svg
        width={glyph}
        height={(glyph * SIZE.height) / SIZE.width}
        viewBox={`0 0 ${SIZE.width} ${SIZE.height}`}
      >
        <Path d={CELL} fill={inkOf(String(plan.account.driver), "fine")} />
      </Svg>
      <AppText
        className={`shrink ${large ? "text-base" : "text-sm"} ${plan.named ? "font-t3-bold" : "font-t3-medium"}`}
        numberOfLines={1}
      >
        {plan.name}
      </AppText>
      {meta === null ? null : (
        <AppText className="shrink text-xs text-foreground-muted" numberOfLines={1}>
          {meta}
        </AppText>
      )}
    </View>
  );
}

/**
 * What else stands on a plan: the Cells on it now, whether new Cells start on it, and resets it
 * can spend; then, where new Cells start on another account of its provider, the way here.
 */
function Aside(props: { readonly plan: PlanReading; readonly newCells: NewCellsOf }) {
  const { plan } = props;
  const credits = plan.account.limits.resetCredits?.availableCount ?? 0;
  const newCells = props.newCells.on(plan);
  const words = [
    plan.working === 0 ? null : plan.working === 1 ? "1 Cell on it" : `${plan.working} Cells on it`,
    newCells.kind === "here" ? "New Cells start here" : null,
    credits === 0 ? null : credits === 1 ? "1 reset to spend" : `${credits} resets to spend`,
  ].filter((each) => each !== null);
  if (words.length === 0 && newCells.kind !== "use") return null;
  return (
    <View className="flex-row flex-wrap items-center gap-x-3 gap-y-2">
      {words.length > 0 ? (
        <AppText className="shrink text-xs text-foreground-muted">{words.join(" · ")}</AppText>
      ) : null}
      {newCells.kind === "use" ? (
        <Pressable
          onPress={() => props.newCells.use(newCells)}
          accessibilityRole="button"
          className="rounded-full bg-foreground/8 px-3 py-1.5 active:opacity-70"
        >
          <AppText className="text-xs font-t3-medium text-foreground">Start new Cells here</AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

function Rows(props: { readonly plan: PlanReading; readonly clocks: Clocks }) {
  const inkOf = useInkOf();
  const driver = String(props.plan.account.driver);
  return (
    <View className="gap-4">
      {props.plan.rows.map((row) => (
        <Row
          key={row.label}
          row={row}
          ink={inkOf(driver, row.reading.tone)}
          clocks={props.clocks}
        />
      ))}
    </View>
  );
}

/** The plan you're on: the ring you tapped, grown, where it stands, then its windows. */
function Current(props: {
  readonly plan: PlanReading;
  readonly clocks: Clocks;
  readonly newCells: NewCellsOf;
}) {
  const { plan, clocks } = props;
  const inkOf = useInkOf();
  const innerOf = useInnerOf();
  const binding = bindingOf(plan);
  const figure = ringFigure(plan, clocks.now);
  const standing = standingOf(plan, clocks.now, clocks.clock, formatDuration);
  const ink = inkOf(String(plan.account.driver), plan.tone);
  const used = plan.tone === "out" ? 100 : binding === null ? 0 : 100 - binding.left;
  return (
    <View className="gap-5 rounded-2xl bg-grouped-card p-5">
      <View className="flex-row items-center gap-4">
        <Dial size={68} used={used} ink={ink} mark={paceMark(plan)} inner={innerOf(plan)}>
          <AppText
            className="text-lg font-t3-bold text-foreground"
            style={[NUMBERS, { letterSpacing: -0.4 }, toneInk(plan.tone)]}
          >
            {figure === null ? "–" : plan.tone === "out" ? figure : `${figure}%`}
          </AppText>
        </Dial>
        <View className="min-w-0 flex-1 gap-1">
          <Name plan={plan} large />
          {standing === null ? null : (
            <View>
              <AppText
                className="text-sm font-t3-medium text-foreground"
                style={[NUMBERS, toneInk(standing.tone)]}
              >
                {standing.lead}
              </AppText>
              {standing.detail === null ? null : (
                <AppText className="text-xs text-foreground-muted" style={NUMBERS}>
                  {standing.detail}
                </AppText>
              )}
            </View>
          )}
        </View>
      </View>
      <Rows plan={plan} clocks={clocks} />
      <Aside plan={plan} newCells={props.newCells} />
    </View>
  );
}

function Other(props: {
  readonly plan: PlanReading;
  readonly clocks: Clocks;
  readonly newCells: NewCellsOf;
}) {
  return (
    <View className="gap-4 rounded-2xl bg-grouped-card p-4">
      <Name plan={props.plan} />
      <Rows plan={props.plan} clocks={props.clocks} />
      <Aside plan={props.plan} newCells={props.newCells} />
    </View>
  );
}

/** A row on the card's foot: a way somewhere, with its chevron. */
function Way(props: { readonly label: string; readonly onPress: () => void }) {
  return (
    <Pressable
      onPress={props.onPress}
      accessibilityRole="link"
      className="flex-row items-center rounded-2xl bg-grouped-card px-4 py-3.5 active:opacity-70"
    >
      <AppText className="text-sm text-foreground">{props.label}</AppText>
      <View className="ml-auto">
        <SymbolView name="chevron.right" size={12} tintColorClassName="accent-icon-muted" />
      </View>
    </Pressable>
  );
}

/** Accounts that report no limits because they are signed out, each a way to sign in. */
function SignedOut(props: {
  readonly accounts: ReadonlyArray<SignedOutAccount>;
  readonly onSignIn: () => void;
}) {
  if (props.accounts.length === 0) return null;
  return (
    <View className="gap-2.5">
      <AppText className="px-1 text-xs font-t3-medium text-foreground-muted">Signed out</AppText>
      <View className="rounded-2xl bg-grouped-card">
        {props.accounts.map((account, index) => (
          <Pressable
            key={account.key}
            onPress={props.onSignIn}
            accessibilityRole="button"
            accessibilityLabel={`Sign in to ${account.displayName ?? providerNameOf(account.driver)}`}
            className={`flex-row items-center gap-3 px-4 py-3.5 active:opacity-70 ${index > 0 ? "border-t border-foreground/8" : ""}`}
          >
            <AppText className="shrink text-sm text-foreground" numberOfLines={1}>
              {account.displayName ?? providerNameOf(account.driver)}
            </AppText>
            <AppText className="ml-auto text-sm font-t3-medium text-foreground-muted">
              Sign in
            </AppText>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

/**
 * The Cell whose ring opened the sheet: how full its context is, toward where it tidies
 * itself. Nothing until its provider has said.
 */
function ThisCell(props: { readonly threadId: string }) {
  const environmentId = useThreadShellsSelected(
    (threads) => threads.find((one) => one.id === props.threadId)?.environmentId ?? null,
  );
  const aski = useIsAskiChat(props.threadId);
  const usage = useContextWindow(
    environmentId === null ? null : { environmentId, threadId: props.threadId },
  );
  const percent = usage === null ? null : towardCompaction(usage).usedPercentage;
  if (percent === null) return null;
  const full = Math.round(percent);
  return (
    <View className="gap-2.5">
      <AppText className="px-1 text-xs font-t3-medium text-foreground-muted">
        {aski ? "Aski" : THIS_CELL}
      </AppText>
      <View
        className="gap-2 rounded-2xl bg-grouped-card p-4"
        accessible
        accessibilityLabel={`${CONTEXT}: ${contextFull(full)}. ${CONTEXT_TIDIES}`}
      >
        <View className="flex-row items-baseline gap-2">
          <AppText className="text-sm text-foreground">{CONTEXT}</AppText>
          <AppText className="min-w-0 flex-1 text-xs text-foreground-muted" numberOfLines={1}>
            {CONTEXT_TIDIES}
          </AppText>
          <AppText className="text-sm font-t3-bold text-foreground" style={NUMBERS}>
            {contextFull(full)}
          </AppText>
        </View>
        <View className="h-1.5 justify-center">
          <View className="absolute inset-0 rounded-full bg-foreground/12" />
          {full > 0 ? (
            <View
              className="absolute inset-y-0 left-0 rounded-full bg-foreground"
              style={{ width: `${full}%` }}
            />
          ) : null}
        </View>
      </View>
    </View>
  );
}

/**
 * The ring's card, as the Mac's (`apps/web/src/stemcells/limits/PlanBoard.tsx`): the plan you're
 * on, then every other plan, the most room first, then the way to the Usage page. Opened from a
 * chat's ring, that Cell stands first.
 */
function PlanCard(props: {
  readonly onUsage: () => void;
  /** Settings › Providers, where an account signs in. */
  readonly onAccounts: () => void;
}) {
  const now = useNowMinuteMs();
  const cell = usePlansCell();
  const { plans, ring, newCellsOf, signedOut } = usePlans(now, cell);
  const setNewCells = useSetNewCellsSelection();
  const addClaudeAccount = useAddClaudeAccount();
  const [adding, setAdding] = useState(false);
  const clocks = { now, clock: clockOf(now) };
  const newCells: NewCellsOf = {
    on: newCellsOf,
    use: (change) => void setNewCells(change.environmentId, change.selection),
  };
  const [first, ...rest] = boardOrder(plans, ring);
  return (
    <ScrollView contentContainerClassName="items-center px-5 pt-7 pb-12">
      <View className="w-full gap-6" style={{ maxWidth: MOST_WIDE }}>
        <View className="gap-1.5 px-1">
          <AppText className="text-2xl font-t3-bold text-foreground">Limits</AppText>
          <View className="flex-row items-center gap-2">
            <View className="h-3 w-0.5 rounded-full bg-foreground/75" />
            <AppText className="shrink text-xs text-foreground-muted">{PACE_LEGEND}</AppText>
          </View>
        </View>
        {cell === null ? null : <ThisCell threadId={cell} />}
        {first === undefined ? (
          <AppText className="px-1 text-sm text-foreground-muted">
            No plan has said its limits yet.
          </AppText>
        ) : (
          <Current plan={first} clocks={clocks} newCells={newCells} />
        )}
        {rest.length > 0 ? (
          <View className="gap-2.5">
            <AppText className="px-1 text-xs font-t3-medium text-foreground-muted">
              {rest.length === 1 ? "Your other plan" : "Your other plans"}
            </AppText>
            {rest.map((plan) => (
              <Other key={plan.account.key} plan={plan} clocks={clocks} newCells={newCells} />
            ))}
          </View>
        ) : null}
        <SignedOut accounts={signedOut} onSignIn={props.onAccounts} />
        <View className="gap-2.5">
          {addClaudeAccount === null ? null : (
            <Way
              label={adding ? "Adding a Claude account…" : "Add a Claude account"}
              onPress={() => {
                if (adding) return;
                setAdding(true);
                void addClaudeAccount()
                  .then((added) => {
                    if (added) props.onAccounts();
                  })
                  .finally(() => setAdding(false));
              }}
            />
          )}
          <Way label="Usage" onPress={props.onUsage} />
          {plans.length > 1 && plans.some((plan) => !plan.named) ? (
            <AppText className="px-1 text-xs text-foreground-muted">
              Name your plans in Settings › Providers.
            </AppText>
          ) : null}
        </View>
      </View>
    </ScrollView>
  );
}

/**
 * Every plan, in a sheet the rings open (`sheet.ts`): iOS's page sheet, which a swipe down
 * closes; Android's full-screen modal, which Back closes.
 */
export function PlanSheet() {
  const shown = usePlansShown();
  const navigation = useNavigation();
  return (
    <Modal
      visible={shown}
      presentationStyle="pageSheet"
      animationType="slide"
      onRequestClose={hidePlans}
    >
      <View className="flex-1 bg-sheet-solid">
        <PlanCard
          onUsage={() => {
            hidePlans();
            openSettings(navigation, "SettingsUsage");
          }}
          onAccounts={() => {
            hidePlans();
            openSettings(navigation, "SettingsProviderAccounts");
          }}
        />
      </View>
    </Modal>
  );
}
