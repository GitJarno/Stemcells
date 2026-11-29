// A Cell's creature: the web's own plain TypeScript, imported here and nowhere else, so the
// web must keep these modules free of the DOM. The phone draws the frame itself (`figure.ts`);
// `figure.test.ts` draws every mood on every body through them.

export {
  moment,
  performing,
  play,
  poke,
  stand,
  standingOf,
  stroke,
} from "../../../../web/src/stemcells/cell/acting.ts";
export { type Stroking, stroking } from "../../../../web/src/stemcells/cell/stroke.ts";
export { clockSeconds, isBlinking } from "../../../../web/src/stemcells/cell/blink.ts";
export { chosenVersion, onChosen, setChosen } from "../../../../web/src/stemcells/cell/chosen.ts";
export {
  bodyOf,
  type Entrance,
  entering,
  frameFor,
  frameShown,
  prepare,
  sceneFor,
} from "../../../../web/src/stemcells/cell/cast.ts";
export { mannerOf } from "../../../../web/src/stemcells/cell/manner.ts";
export { FRAMES, type Ground, keylined } from "../../../../web/src/stemcells/cell/keyline.ts";
export { ACTS, BODIES, paletteOf } from "../../../../web/src/stemcells/cell/kit.ts";
export {
  asksYou,
  BODY_BELOW_MIDDLE,
  bodyLift,
  BOX,
  type Mood,
  MOODS,
  POINTS_PER_PIXEL,
} from "../../../../web/src/stemcells/cell/look.ts";
export { dayOf, type Look, lookOf, looksOf } from "../../../../web/src/stemcells/cell/looks.ts";
export {
  BEAT,
  type CellScene,
  MARGIN,
  type MiniFrame,
  onBeat,
  sceneOf,
  wornLook,
} from "../../../../web/src/stemcells/cell/scene.ts";
export {
  BLOCKS,
  empty,
  formingPart,
  HOP,
  inBlocks,
} from "../../../../web/src/stemcells/cell/forming.ts";
export { GLYPHS } from "../../../../web/src/stemcells/words/spawn/plan.ts";
export type { Activity } from "../../../../web/src/stemcells/cell/activity.ts";
export { subcellFace } from "../../../../web/src/stemcells/cell/subcell.ts";
export { oneLinerOf } from "../../../../web/src/stemcells/composer/oneLiner.ts";
export { cellNameOf } from "../../../../../stemcells/words/cellNames.ts";
export {
  type Act,
  moved,
  performerOf,
  poseAt,
  STILL,
} from "../../../../web/src/stemcells/cell/model/acts.ts";
export { figureOf, type Pose } from "../../../../web/src/stemcells/cell/model/body.ts";
export {
  drawSprite,
  type Sprite,
  tallerView,
  type View as SpriteView,
  wholeView,
} from "../../../../web/src/stemcells/cell/model/sprite.ts";
export { roomOver, wear, wornLayers } from "../../../../web/src/stemcells/cell/model/worn.ts";
export type { Layer } from "../../../../web/src/stemcells/cell/sprite.ts";
export {
  actOf,
  grownOf,
  hueOfBody,
  seedOf,
} from "../../../../web/src/stemcells/cell/model/stance.ts";
