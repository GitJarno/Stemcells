import { useState } from "react";

import type { Award } from "../../../../../stemcells/ledger/marks.ts";
import { evidenceOf, MARK_NAMES, saidOf } from "../../../../../stemcells/words/marks.ts";
import { CellStill } from "../cell/CellStill";
import type { Ground } from "../cell/keyline";
import { castLookOf } from "../cell/looks";
import { useCellGround } from "../upstream/appearance";
import { useLives } from "../upstream/lineage";
import {
  SettingsPageContainer,
  SettingsSection,
  Toggle,
  ToggleGroup,
  useNowMinuteMs,
} from "../upstream/settings";
import { Tooltip, TooltipPopup, TooltipTrigger } from "../upstream/ui";
import {
  type Avatar,
  avatarsOf,
  isAwake,
  type Life,
  livedMs,
  type Order,
  ORDERS,
  type Spend,
  spentOf,
  spotlightOf,
  tallyOf,
  tokensOf,
} from "./lineage";
import { MarkIcon } from "./MarkIcon";
import { useMarks } from "./marks";
import { ProviderCell } from "./ProviderCell";
import { useSpend } from "./spend";

// Settings › Lineage: every name a Cell has been dealt, and the lives lived under it. A name
// comes back, so each chat that drew it is a new life of the same avatar, in the look it was
// dealt the day it was born. A face opens its card with every life, and each life lists the
// marks it earned. The Cells here stand still: a page of many costs no frames.

/** What a life wears here: its name's own look, whatever the season it was born in. */
const lookOfLife = (life: Life): readonly string[] => {
  const own = castLookOf(life.name);
  return own === undefined ? [] : [own];
};

const ORDER_NAMES: Readonly<Record<Order, string>> = {
  lives: "Most lives",
  spent: "Most spent",
  newest: "Newest",
  oldest: "Oldest",
};

const isOrder = (value: string): value is Order => Object.hasOwn(ORDER_NAMES, value);

/** "3 min", "2 h 14 min", "5 days". */
function spanOf(ms: number): string {
  const minutes = Math.round(ms / 60_000);
  if (minutes < 60) return `${Math.max(1, minutes)} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return minutes % 60 === 0 ? `${hours} h` : `${hours} h ${minutes % 60} min`;
  return `${Math.round(hours / 24)} days`;
}

const dateOf = (ms: number) =>
  new Date(ms).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

/** "≥$4.20 · 1.2M tokens", or the tokens alone when nothing had a price. */
const spendLine = (spend: Spend) =>
  spend.costUsd === null ? spentOf(spend) : `${spentOf(spend)} · ${tokensOf(spend.tokens)} tokens`;

const livesWord = (n: number) => `${n} ${n === 1 ? "life" : "lives"}`;

export function LineageSettingsPanel() {
  const read = useLives();
  const spend = useSpend();
  const lives =
    spend === null
      ? read.lives
      : read.lives.map((life) => {
          const spent = spend.byKey.get(life.key);
          return spent === undefined ? life : { ...life, spend: spent };
        });
  const now = useNowMinuteMs();
  const ground = useCellGround();
  const [order, setOrder] = useState<Order>("lives");
  const [open, setOpen] = useState<string | null>(null);
  const avatars = avatarsOf(lives).sort(ORDERS[order]);
  const spotlight = spotlightOf(avatars);
  const toggle = (name: string) => setOpen((current) => (current === name ? null : name));

  return (
    <SettingsPageContainer>
      <SettingsSection
        id="lineage"
        title="Lineage"
        headerAction={
          avatars.length > 0 ? (
            <ToggleGroup
              aria-label="Order"
              value={[order]}
              onValueChange={(next) => {
                const value = next[0];
                if (value !== undefined && isOrder(value)) setOrder(value);
              }}
            >
              {(Object.keys(ORDER_NAMES) as Order[]).map((key) => (
                <Toggle key={key} value={key}>
                  {ORDER_NAMES[key]}
                </Toggle>
              ))}
            </ToggleGroup>
          ) : null
        }
        variant="plain"
      >
        {avatars.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {read.loading
              ? "Reading your Cells' lives…"
              : "No Cell has lived yet. Each chat is a Cell, and its name is kept here once it has one."}
          </p>
        ) : (
          <div className="flex flex-col gap-4">
            <p className="text-xs text-muted-foreground">
              {tallyOf(avatars, now)}
              {spend?.since != null ? ` · spend counted since ${dateOf(spend.since)}` : ""}
            </p>
            {spotlight !== undefined ? (
              <button
                type="button"
                className="flex items-center gap-4 rounded-xl border border-border bg-card p-4 text-left"
                aria-expanded={open === spotlight.name}
                onClick={() => toggle(spotlight.name)}
              >
                <CellStill
                  name={spotlight.lives.at(-1)!.threadId}
                  look={lookOfLife(spotlight.lives.at(-1)!)}
                  provider={spotlight.lives.at(-1)!.driver}
                  points={4}
                  ground={ground}
                />
                <span className="flex flex-col gap-0.5">
                  <span className="text-xs text-muted-foreground">Most lives</span>
                  <span className="text-lg font-medium text-foreground">{spotlight.name}</span>
                  <span className="text-xs text-muted-foreground">
                    {livesWord(spotlight.lives.length)} · first born {dateOf(spotlight.firstBorn)}
                    {spotlight.spend !== null ? ` · ${spentOf(spotlight.spend)}` : ""}
                  </span>
                </span>
              </button>
            ) : null}
            <div className="grid grid-flow-dense grid-cols-[repeat(auto-fill,minmax(7rem,1fr))] gap-2">
              {avatars.flatMap((avatar) => [
                <AvatarTile
                  key={avatar.name}
                  avatar={avatar}
                  open={open === avatar.name}
                  awake={avatar.lives.some((life) => isAwake(life, now))}
                  ground={ground}
                  onToggle={() => toggle(avatar.name)}
                />,
                ...(open === avatar.name
                  ? [
                      <AvatarCard
                        key={`${avatar.name}:card`}
                        avatar={avatar}
                        now={now}
                        ground={ground}
                      />,
                    ]
                  : []),
              ])}
            </div>
          </div>
        )}
      </SettingsSection>
    </SettingsPageContainer>
  );
}

function AvatarTile(props: {
  readonly avatar: Avatar;
  readonly open: boolean;
  readonly awake: boolean;
  readonly ground: Ground;
  readonly onToggle: () => void;
}) {
  const latest = props.avatar.lives.at(-1)!;
  return (
    <button
      type="button"
      className={`flex flex-col items-center gap-1.5 rounded-lg border bg-card px-2 pt-3 pb-2 ${
        props.open ? "border-foreground/40" : "border-border"
      }`}
      aria-expanded={props.open}
      aria-label={`${props.avatar.name}, ${livesWord(props.avatar.lives.length)}${props.awake ? ", active" : ""}`}
      onClick={props.onToggle}
    >
      <CellStill
        name={latest.threadId}
        look={lookOfLife(latest)}
        provider={latest.driver}
        points={2}
        ground={props.ground}
      />
      <span className="max-w-full truncate text-sm text-foreground">{props.avatar.name}</span>
      <span className="text-xs text-muted-foreground">
        {livesWord(props.avatar.lives.length)}
        {props.awake ? " · active" : ""}
      </span>
      {props.avatar.spend !== null ? (
        <span className="text-xs text-muted-foreground tabular-nums">
          {spentOf(props.avatar.spend)}
        </span>
      ) : null}
    </button>
  );
}

/** The marks a life earned, each with what shows it; the day and the sentence on hover. */
function LifeMarks(props: { readonly awards: readonly Award[] }) {
  if (props.awards.length === 0) return null;
  return (
    <ul className="mt-1 flex flex-wrap gap-x-3 gap-y-1" aria-label="Marks">
      {props.awards.map((award) => (
        <Tooltip key={award.mark}>
          <TooltipTrigger render={<li className="flex items-center gap-1.5 text-xs" />}>
            <MarkIcon mark={award.mark} className="size-3.5 shrink-0 text-foreground" />
            <span className="text-foreground">{MARK_NAMES[award.mark]}</span>
            <span className="text-muted-foreground tabular-nums">{evidenceOf(award)}</span>
          </TooltipTrigger>
          <TooltipPopup side="bottom" align="start">
            {dateOf(Date.parse(award.at))}: {saidOf(award)}
          </TooltipPopup>
        </Tooltip>
      ))}
    </ul>
  );
}

/** An avatar's every life, oldest first, under its row. */
function AvatarCard(props: {
  readonly avatar: Avatar;
  readonly now: number;
  readonly ground: Ground;
}) {
  const marks = useMarks(props.avatar.lives);
  return (
    <div className="col-span-full flex flex-col gap-3 rounded-lg border border-border bg-card p-4">
      <p className="text-sm font-medium text-foreground">
        {props.avatar.name} · {livesWord(props.avatar.lives.length)}
        {props.avatar.spend !== null ? (
          <span className="font-normal text-muted-foreground">
            {" "}
            · {spendLine(props.avatar.spend)}
          </span>
        ) : null}
      </p>
      <ol className="flex flex-col gap-2">
        {props.avatar.lives.map((life) => (
          <li key={life.key} className="flex items-center gap-3">
            <CellStill
              name={life.threadId}
              look={lookOfLife(life)}
              provider={life.driver}
              points={1}
              ground={props.ground}
            />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-sm text-foreground">{life.title}</span>
              <span className="flex items-center gap-1.5 truncate text-xs text-muted-foreground">
                <ProviderCell driver={life.driver} className="size-3 shrink-0" />
                {life.provider} · {life.project} · born {dateOf(life.born)} · lived{" "}
                {spanOf(livedMs(life))}
                {life.spend !== undefined ? ` · ${spendLine(life.spend)}` : ""}
              </span>
              <LifeMarks awards={marks.get(life.key) ?? []} />
            </span>
            <span className="shrink-0 text-xs text-muted-foreground">
              {isAwake(life, props.now) ? "Active" : life.archived ? "Archived" : "Settled"}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
