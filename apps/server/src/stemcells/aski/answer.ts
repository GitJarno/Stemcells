import * as Schema from "effect/Schema";

/**
 * What Aski's compiler answers: which pieces of the message belong to which Cell, the resolved
 * names, and an optional lightly polished prompt for each Cell. Project deletion and archival are
 * intentionally absent from the schema. `stemcells/orchestrator/check.ts` verifies every field.
 */
export const CompilerAnswer = Schema.Struct({
  acts: Schema.Array(
    Schema.Struct({
      kind: Schema.Literals(["start", "new"]),
      pieces: Schema.Array(Schema.Number),
      place: Schema.optionalKey(Schema.String),
      placeHeard: Schema.optionalKey(Schema.String),
      model: Schema.optionalKey(Schema.String),
      modelHeard: Schema.optionalKey(Schema.String),
      effort: Schema.optionalKey(Schema.String),
      count: Schema.optionalKey(Schema.Number),
      title: Schema.optionalKey(Schema.String),
      prompt: Schema.optionalKey(Schema.String),
      after: Schema.optionalKey(Schema.Array(Schema.Number)),
      afterHeard: Schema.optionalKey(Schema.String),
      apart: Schema.optionalKey(Schema.Boolean),
      apartHeard: Schema.optionalKey(Schema.String),
    }),
  ),
  setup: Schema.Array(Schema.Number),
  talk: Schema.Array(Schema.Number),
});

export type CompilerAnswer = typeof CompilerAnswer.Type;
