import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";

/**
 * Claude Code reads the person's whole setup from its config folder (`CLAUDE_CONFIG_DIR`) and
 * nothing from `~/.claude` beside it, so a second account's folder starts as a bare agent. These
 * are the parts an account folder links from the default one. The login (`.claude.json`,
 * `.credentials.json`), caches, locks and each session's runtime files stay the account's own.
 */
export const SHARED_SETUP = [
  "CLAUDE.md",
  "settings.json",
  "keybindings.json",
  "rules",
  "skills",
  "commands",
  "agents",
  "workflows",
  "output-styles",
  "themes",
  "agent-memory",
  "plugins",
  // Transcripts and auto-memory: a Cell moved to another account resumes the very same file.
  "projects",
] as const;

export type SharedEntry = (typeof SHARED_SETUP)[number];

export interface Shared {
  readonly linked: ReadonlyArray<SharedEntry>;
  /** What the folder already has of its own, left exactly as it is. */
  readonly kept: ReadonlyArray<SharedEntry>;
}

/**
 * Links each of `entries` that `from` has into `into`, where `into` has nothing by that name.
 * Never replaces, moves or deletes anything, so running it again changes nothing.
 */
export const shareClaudeSetup = Effect.fn("Stemcells.shareClaudeSetup")(function* (input: {
  readonly from: string;
  readonly into: string;
  readonly entries: ReadonlyArray<SharedEntry>;
}) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const realPath = (file: string) => fs.realPath(file).pipe(Effect.option);
  const present = (file: string) => fs.lstat(file).pipe(Effect.option, Effect.map(Option.isSome));

  const linked: Array<SharedEntry> = [];
  const kept: Array<SharedEntry> = [];
  yield* fs.makeDirectory(input.into, { recursive: true });
  for (const entry of input.entries) {
    const source = path.join(input.from, entry);
    const sourceReal = yield* realPath(source);
    if (Option.isNone(sourceReal)) continue;
    const target = path.join(input.into, entry);
    if (!(yield* present(target))) {
      const made = yield* fs.symlink(source, target).pipe(
        Effect.as(true),
        // Something took the name since the look: it's the folder's own now.
        Effect.catch((error) =>
          present(target).pipe(
            Effect.flatMap((now) => (now ? Effect.succeed(false) : Effect.fail(error))),
          ),
        ),
      );
      (made ? linked : kept).push(entry);
      continue;
    }
    const targetReal = yield* realPath(target);
    if (Option.isSome(targetReal) && targetReal.value === sourceReal.value) continue;
    kept.push(entry);
  }
  return { linked, kept } satisfies Shared;
});
