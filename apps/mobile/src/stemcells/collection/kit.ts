// The collection's rules and words, as the Mac reads them: the catalogue, Living Colonies,
// Weekly Cycles, Model Strain deltas, celebration selection, and every word either screen shows.
// Imported here and nowhere else, so `cell/hermes.test.ts` checks them for Hermes safety.

export {
  actsToShow,
  MOST_TO_DRESS,
  toggled,
} from "../../../../web/src/stemcells/collection/dress.ts";
export {
  type Baseline,
  baselineAfter,
  type Celebration,
  celebrationOf,
  earnedIds,
  freshFeats,
  rungAbove,
  type Standing,
  standings,
} from "../../../../web/src/stemcells/collection/fresh.ts";
export { type Turns, turns } from "../../../../web/src/stemcells/collection/turns.ts";
export {
  laddersOf,
  type Ladder,
  nextUp,
  rankOf,
  RANKS,
  reachOf,
  secretsOf,
  type Tally,
  tallyOf,
  trackOf,
} from "../../../../../stemcells/ledger/ladders.ts";
export {
  type Collection,
  type Feat,
  FEAT_ACTS,
  type Rarity,
  SEGMENTS,
  type Today,
  unlockedPieces,
  wornIdOf,
} from "../../../../../stemcells/ledger/feats.ts";
export {
  type AutonomyGrade,
  type AutonomyOverview,
  type Colony,
  type GoalInReach,
  type HangarCare,
  type MasteryLadder,
  type MasteryPillar,
  type ModelProfile,
  type NoticeTier,
  type Progression,
  type ProgressionNotice,
  WEEKLY_BURN_USD,
  type WeeklyCycle,
} from "../../../../../stemcells/ledger/progression.ts";
export {
  actWords,
  COLLECTION,
  featName,
  featSaid,
  featTakes,
  ladderName,
  ladderProgress,
  RANK_NAMES,
  RARITY_NAMES,
  rankLine,
  rewardLine,
  rewardShort,
  rungMark,
  SECRET,
  SEGMENT_ABOUT,
  SEGMENT_NAMES,
  todayCounts,
} from "../../../../../stemcells/words/feats.ts";
export {
  bytesWords,
  colonyIdentityOf,
  colonyLevelLine,
  formatMasteryValue,
  goalProgressLine,
  goalTitle,
  masteryName,
  noticeCopy,
  pctWords,
  PILLAR_ABOUT,
  PILLAR_NAMES,
  PROGRESSION,
  STAGE_NAMES,
  stageNameOf,
  strainLabel,
  tokenWords,
  usdWords,
} from "../../../../../stemcells/words/progression.ts";
export {
  type Award,
  type CellRecords,
  type MarkId,
  MARKS,
} from "../../../../../stemcells/ledger/marks.ts";
export {
  evidenceOf,
  MARK_NAMES,
  MARK_TAKES,
  marksCount,
  marksOf,
} from "../../../../../stemcells/words/marks.ts";
export {
  MARK_ICON_BOX,
  MARK_ICON_STROKE,
  MARK_ICONS,
} from "../../../../web/src/stemcells/lineage/markIcons.ts";
