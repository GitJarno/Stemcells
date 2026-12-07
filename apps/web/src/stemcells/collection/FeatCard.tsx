/* oxlint-disable shadcn/no-unknown-classes -- Stemcells' classes live in its own stylesheet (collection.css), outside upstream's Tailwind entry. */
// Unified Mac/Web celebration pill: translucent glass pill at top-center with a single-pass
// provider/rarity rim sheen, living Cell hop, two crisp lines, and one trailing chip.

import { useNavigate } from "@tanstack/react-router";
import { XIcon } from "lucide-react";
import { useEffect, useEffectEvent, useState } from "react";

import { wornIdOf } from "../../../../../stemcells/ledger/feats.ts";
import type { NoticeTier } from "../../../../../stemcells/ledger/progression.ts";
import {
  COLLECTION,
  featName,
  featSaid,
  RARITY_NAMES,
} from "../../../../../stemcells/words/feats.ts";
import { noticeCopy, PROGRESSION } from "../../../../../stemcells/words/progression.ts";
import { moment } from "../cell/acting";
import { clockSeconds } from "../cell/blink";
import { CellStill } from "../cell/CellStill";
import { dayOf, lookOf } from "../cell/looks";
import { cellNameOf } from "../cell/name";
import { reducedMotion } from "../tokens/motion";
import { brandTokenOf } from "../tokens/providers";
import { useCellGround } from "../upstream/appearance";
import { usePrimaryEnvironmentId } from "../upstream/disk";
import { useCellDriver } from "../upstream/providers";
import { toggled } from "./dress";
import type { Celebration } from "./fresh";
import { markSeen, wear } from "./read";
import "./collection.css";

const DWELL_MS: Readonly<Record<NoticeTier, number>> = {
  moment: 3_800,
  milestone: 5_000,
  base: 6_000,
};

export function FeatCard(props: {
  readonly celebration: Celebration;
  readonly worn: readonly string[];
  readonly onDone: () => void;
}) {
  const { celebration } = props;
  const threadId =
    celebration.kind === "feat"
      ? (celebration.standing.state.earned?.threadId ?? null)
      : celebration.kind === "notice"
        ? celebration.notice.threadId
        : celebration.top.threadId;

  const driverFromNotice =
    celebration.kind === "notice"
      ? celebration.notice.driver
      : celebration.kind === "rollup"
        ? celebration.top.driver
        : null;

  const primaryId = usePrimaryEnvironmentId();
  const cellDriver = useCellDriver(
    threadId === null || primaryId === null
      ? null
      : { environmentId: primaryId, threadId, draftId: null },
  );
  const driver = driverFromNotice ?? cellDriver;
  const ground = useCellGround();
  const navigate = useNavigate();
  const [held, setHeld] = useState(false);
  const [day] = useState(() => dayOf(new Date()));
  const done = useEffectEvent(() => props.onDone());

  const seenIds: readonly string[] =
    celebration.kind === "rollup" ? celebration.ids : [celebration.id];
  const dwell = DWELL_MS[celebration.tier];
  const arrived = useEffectEvent(() => {
    markSeen(seenIds);
    if (threadId !== null && !reducedMotion()) moment(threadId, "feat", clockSeconds());
  });

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Mark seen and trigger the Cell's live cheer once on arrival.
  useEffect(() => {
    arrived();
  }, []);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Auto-dismiss after its tier dwell unless pointer or focus holds it.
  useEffect(() => {
    if (held) return;
    const leave = setTimeout(() => done(), dwell);
    return () => clearTimeout(leave);
  }, [held, dwell]);

  const wornId =
    celebration.kind === "feat" ? wornIdOf(celebration.standing.feat.reward) : undefined;
  const name = threadId === null ? null : cellNameOf(threadId);
  const figure = threadId ?? "collection";
  const own = threadId === null ? [] : lookOf(threadId, day);
  const wearing = wornId !== undefined && props.worn.includes(wornId);
  const canWear =
    celebration.kind === "feat" && wornId !== undefined && threadId !== null && !wearing;

  const copy = (() => {
    if (celebration.kind === "feat") {
      const { feat } = celebration.standing;
      return {
        eyebrow: COLLECTION.rarityFeat(RARITY_NAMES[feat.rarity]),
        title: featName(feat),
        story: featSaid(feat, name),
        chip: "View",
      };
    }
    if (celebration.kind === "rollup") {
      const top = noticeCopy(celebration.top, name);
      return {
        eyebrow: PROGRESSION.whileAwayEyebrow,
        title: PROGRESSION.whileAwayTitle(celebration.count),
        story: PROGRESSION.whileAwayStory(top.title),
        chip: `+${celebration.count}`,
      };
    }
    return noticeCopy(celebration.notice, name);
  })();

  const brandVar = brandTokenOf(driver);
  const pillStyle =
    brandVar !== null ? ({ "--pill-hue": `var(${brandVar})` } as React.CSSProperties) : undefined;
  const scene =
    celebration.kind === "feat" && celebration.standing.feat.reward.kind === "act"
      ? `act/${celebration.standing.feat.reward.id}`
      : undefined;

  return (
    <aside
      className="feat-card flex items-center gap-3 border border-border px-3 py-2.5"
      data-notice-tier={celebration.tier}
      style={pillStyle}
      role="status"
      aria-label={`${copy.eyebrow}: ${copy.title}`}
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
    >
      <button
        type="button"
        className="flex min-w-0 flex-1 items-center gap-3 text-start"
        onClick={() => {
          props.onDone();
          void navigate({ to: "/settings/collection" });
        }}
      >
        <div className="feat-emblem grid size-11 shrink-0 place-items-center rounded-2xl">
          <div className="feat-cell-hop">
            <CellStill
              name={figure}
              look={wornId === undefined ? own : [wornId, ...own]}
              provider={driver}
              points={2.5}
              ground={ground}
              scene={scene}
            />
          </div>
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="feat-rarity truncate">{copy.eyebrow}</span>
          <span className="truncate text-sm font-semibold text-foreground">{copy.title}</span>
          <span className="truncate text-xs text-muted-foreground">{copy.story}</span>
        </div>
      </button>
      {canWear ? (
        <button
          type="button"
          className="feat-chip shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold text-foreground"
          onClick={() => {
            if (threadId === null || wornId === undefined) return;
            void wear(threadId, toggled(props.worn, wornId));
            if (!reducedMotion()) moment(threadId, "dressed", clockSeconds());
          }}
        >
          Wear
        </button>
      ) : (
        <span className="feat-chip shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold text-foreground tabular-nums">
          {copy.chip}
        </span>
      )}
      <button
        type="button"
        className="shrink-0 text-muted-foreground hover:text-foreground"
        aria-label={COLLECTION.dismiss}
        onClick={props.onDone}
      >
        <XIcon className="size-3.5" />
      </button>
    </aside>
  );
}
