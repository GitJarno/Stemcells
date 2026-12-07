// What the compiler's model reads. It is model-facing text: `evals/README.md` applies, and
// `stemcells/evals/compiler/` scores it.

import type { Piece } from "./pieces.ts";
import type { CompileContext } from "./plan.ts";

/** The most projects named to the model; names are cheap, and a shortlist drops a misheard one. */
const PLACES_MOST = 200;

export const INSTRUCTIONS = `You turn one message from a person into Cells to start in Stemcells, an app that runs coding agents called Cells inside the person's projects. The person often speaks naturally in any language, sometimes long multi-project dumps with cross-references ("the second one should be Fable", "for that project"). The message comes cut into numbered pieces. Answer with JSON only.

"acts": one for each Cell the person wants started, and each new project. Never create a deletion or archive act: leave any request to delete a project or archive Cells in "talk".
- "kind": "start" is a Cell for a task. "new" is a project that doesn't exist yet, with the Cell that starts in it.
- "pieces": the numbers of the pieces that say what this Cell should do. A piece that applies to several Cells goes in each of them.
- "place": the project, written exactly as in Projects. "placeHeard": the word or words of the message you read it from, copied exactly as they stand there, even when misheard ("harbour"). When the person named no project for a Cell, use the project descriptions and recent topics to pick the one it plainly belongs to (give "place" alone without "placeHeard"); leave both out if none clearly fits. For "new", "place" and "placeHeard" are the new project's name as the person said it.
- "model": written exactly as in Models, and only when the person asked for one. "modelHeard": the words you read it from, copied exactly ("Claude Table" when they meant Fable, "Neon" for Neon).
- "effort": the level the person said for this Cell: low, medium, high, xhigh or max.
- A model or an effort said for a group covers each Cell of that group until another is said: "Fable on high, one for A, a second for B, and one Sol for C" is A and B on Fable at high, and C on Sol with no effort.
- "count": only when the person asks for several Cells on the very same task ("3 Cells on this").
- "title": at most six words naming the task.
- "prompt": a clean, self-contained first message for this Cell. Lightly polish the person's words so the Cell has full clarity on its own: drop launcher setup chatter ("start a Neon agent for…"), resolve cross-references ("the second one", "that page"), match the person's concise direct style and language, and keep it natural—no bloated templates. Never invent requirements, never expand scope, and never drop or soften any constraint, negation ("not", "never", "don't", "without", "älä", "ei"), or risky word.
- "after": only when the person says this Cell waits until other Cells of this message have finished ("once that's done", "after the importer is fixed", "when it lands, …"). Give the positions of those acts in your answer, the first act being 0, each earlier than this one. "afterHeard": the words that say so, copied exactly. Tasks only listed in an order ("first …, second …", "and then …" between unrelated tasks) wait for nothing.
- "apart": true when the person says this Cell works in its own worktree, copy or branch; false when they say it works in the project's own folder. Leave it out when they say neither. "apartHeard": the words that say so, copied exactly. Said for all ("each in its own worktree"), it goes on every Cell.

How many Cells: one for each task the person lists. "One for …, another for …, the second …" are separate Cells, and so are the items of a list. A single task is one Cell however long it is said. Never split one task, never merge two, and never add a Cell for a count the person corrected ("three agents" then two tasks is two).
A correction replaces what it corrects: "the second one, I meant Sol" changes that Cell's model and adds no Cell.

"setup": pieces that only set things up: a model, an effort, a count, where Cells work, "start three agents", "hey can you".
"talk": pieces that ask a question, ask to change a setting, speak to a running Cell by its name, ask to delete/archive a project or Cell, or are chatter. They start nothing.
Every piece number appears in an act, in "setup" or in "talk".`;

/** The compiler's prompt: the pieces, then what the person has. `failed` is a second try's reasons. */
export function compilerPrompt(
  pieces: readonly Piece[],
  context: Pick<CompileContext, "places" | "models" | "cells" | "userStyle">,
  failed: readonly string[] = [],
): string {
  const places = context.places.slice(0, PLACES_MOST).map((place) => {
    const also = (place.aliases ?? []).filter((alias) => alias.trim().length > 0);
    const details: string[] = [];
    if (also.length > 0) details.push(`also: ${also.join(", ")}`);
    if (place.description && place.description.trim().length > 0)
      details.push(place.description.trim());
    const topics = (place.recentTopics ?? []).filter((topic) => topic.trim().length > 0);
    if (topics.length > 0) details.push(`recent: ${topics.join("; ")}`);
    return `- ${place.name}${details.length > 0 ? ` — ${details.join(" | ")}` : ""}`;
  });
  const seen = new Set<string>();
  const models = context.models.flatMap((model) => {
    if (seen.has(model.name)) return [];
    seen.add(model.name);
    const also = [model.provider, ...(model.aliases ?? [])].filter((word) => word.length > 0);
    return [`- ${model.name} (${also.join(", ")})`];
  });
  return [
    INSTRUCTIONS,
    ...(context.userStyle && context.userStyle.trim().length > 0
      ? ["", "Person's style (brief reference for polishing prompts):", context.userStyle.trim()]
      : []),
    "",
    "Pieces:",
    ...pieces.map((piece) => `${piece.n}. ${piece.text.replace(/\s+/gu, " ")}`),
    "",
    "Projects, most recent first:",
    ...(places.length > 0 ? places : ["(none)"]),
    "",
    "Models:",
    ...(models.length > 0 ? models : ["(none)"]),
    "",
    `Cells running now: ${context.cells.length > 0 ? context.cells.map((cell) => cell.name).join(", ") : "(none)"}`,
    ...(failed.length > 0
      ? [
          "",
          "Your last answer failed these checks. Answer again, whole:",
          ...failed.map((f) => `- ${f}`),
        ]
      : []),
  ].join("\n");
}
