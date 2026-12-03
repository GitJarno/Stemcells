# How Stemcells stays on T3

Stemcells is T3 Code plus a layer of its own. T3's team keeps building
providers, models, remote access and security; Stemcells builds the
experience on top. This document is how we keep taking their work cheaply
for as long as Stemcells exists, while building ours freely.

## What taking upstream's work costs

Every time we merge `upstream/main` we can pay in three ways:

1. **Conflicts.** Git can't merge a line both sides changed. The cost grows
   with how many upstream lines we've changed, times how often upstream
   touches those lines.
2. **Silent breakage.** The merge is clean, but something we relied on
   changed meaning: a renamed field, a new status value, a component that
   now needs a prop. This is worse than a conflict because nothing points
   at it. The cost grows with how much of upstream's code we lean on, and
   how deep inside it we reach.
3. **Fixes we carry alone.** A change we make to upstream code that
   upstream never gets is ours to re-apply and defend on every merge,
   forever.

Each rule below exists to lower one of these. When a rule doesn't fit a
case, go back to the three costs and choose what keeps them lowest.

## 1. Add, don't edit — against conflicts

- Our code lives in our own folders:
  - `apps/web/src/stemcells/`
  - `apps/server/src/stemcells/`
  - `apps/mobile/src/stemcells/`
  - `apps/desktop/src/stemcells/`
  - `packages/stemcells-*`
  - `stemcells/` for docs, plans and scripts.

  New files never conflict.

- An upstream file changes only at a **seam**: the smallest edit that hands
  control to our code, ideally an import and one line. Every seam has a
  row under `stemcells/seams/` with its reason, in the file
  `stemcells/seams.md` names for its path.
- Put seams where upstream rarely edits: route roots, registries,
  constants. Avoid the files upstream changes every day. `drift` shows each
  seam file's upstream commits over the last 90 days; a hot file is a bad
  place for a seam.
- **In a hot file, all of ours comes through one import, on its first
  line** (`import * as Stemcells from …`). Upstream edits its import
  blocks every day and rarely a file's first line; our import lines in the
  middle of the block were most of the 2026-10-21 sync's code conflicts
  (`seams.md`, One import per hot file).
- **A seam that only swaps a module or wraps an export is a substitute
  instead.** The web's and the phone's builds hand upstream's code our
  module where it imports one of upstream's, so the importing file stays
  untouched (`seams.md`, Substitutes).
- Never reformat, rename, move or tidy upstream code. Each of those is a
  conflict waiting for the next merge.
- We never edit upstream's tests: our cases go in our own files, and a
  test our change breaks goes on the skip list with its reason
  (`stemcells/upstream-skips.txt`).
- `stemcells/scripts/drift` fails on any changed upstream file that
  no row names. It prints the total, so the fork's size is
  always visible.

## 2. Lean on contracts, not internals — against silent breakage

- **One adapter per app.** Only an app's `src/stemcells/upstream/` folder
  imports upstream modules: the web's, the server's, the phone's and the
  desktop's. The rest of that app's code of ours imports from its adapter,
  tests too: what a test stands on of upstream's is a `*.fixture.ts` in
  the adapter. When upstream changes shape, the type checker fails inside
  the adapter, and that's the one place to fix.
- **Prefer upstream's public surfaces**, which they also have to keep
  stable for themselves. In rough order:
  1. The schemas in `@t3tools/contracts`.
  2. The state hooks in `client-runtime`.
  3. Settings.
  4. Provider `launchArgs`.
  5. The orchestration MCP tools.
  6. Keybinding config.

  A component's internals come last.

- **Contract tests.** Every upstream behaviour we depend on gets a test in
  our tree that pins it. Examples: the thread status values we map to a
  Cell's mood, the MCP tool names Aski calls, `ChatView` rendering a thread
  from props. These run on every sync, and a red one names the contract
  that moved.
- **Boundaries are checked, not trusted.** Each app's `boundary.test.ts`
  runs one shared check (`stemcells/boundary/check.ts`), which fails when
  our code imports upstream outside that app's adapter. Another app's code
  of ours counts as ours (the phone's `kit.ts` files draw with the web's);
  another app's adapter doesn't. Our folder at the repository's root, which
  every app shares, has no adapter: `stemcells/boundary/boundary.test.ts`
  fails when anything in it imports upstream.

## 3. Own our state and our wire

- **Upstream owns its database and migrations.** We never add a migration
  to their sequence: the numbers would collide on the next merge, and
  leaving their schema would no longer be possible.
- **Our durable state lives in our own store:** tab layouts, Cell
  identities, achievements, Aski's memory.
  - UI-only state goes in browser storage under a `stemcells.` prefix.
  - Server state goes in our own SQLite file under `~/.stemcells`.
  - Upstream IDs (thread, project, environment) are our keys. We never add
    columns to their tables.
- **Our server endpoints live under `/api/stemcells/`**, mounted with one
  seam. We don't add methods to their RPC group, which every upstream
  feature edits.

## 4. Compose the interface, don't rewrite it

- **Wrap upstream components and replace whole views at the route.** Our
  pane renders their `ChatView`, and our tab strip sits around their
  outlet. Never copy a component to change it: a copied 6,000-line file is
  a fork inside the fork.
- **Our design tokens live in our own CSS layer.** It overrides upstream's
  variables through the cascade. We don't edit their stylesheet.
- **Words:** our views say Cell and Aski. Upstream's strings stay until one
  of our views replaces the one that shows them. Two exceptions, both made
  by the builds and never in upstream's files: the app's name, and the
  words upstream writes inline for a thread and a subagent (The name
  transform, below).

## 5. Fixes we carry alone — small, and upstream only when asked

- **Ask of every change: would any T3 user want this?** That covers bug
  fixes and extension points. Examples: "register a settings page",
  "`ChatView` safe to render twice", "a system prompt per thread".
  - **If yes**, it would ideally live upstream, where each sync brings it
    for free. We don't open pull requests to T3 unless the person asks:
    we carry it as a seam, as small as rule 1 makes it, and `seams.md`
    says upstream could take it. If T3 ships the same thing, the next
    sync deletes our seam.
  - **If no**, it's Stemcells' own and lives in our folders: identity,
    Aski, Cells, delight.
- When the person asks to offer one, build it on a branch from
  `upstream/main`, so the pull request carries nothing of ours, and name
  the pull request in the seam until it lands.

## 6. Sync small and often

- **Nightly.** Conflicts and breakage get harder to understand with every
  commit in a batch. One day of upstream is small enough to read.
- **Merge, never rebase or squash upstream's history.** Shared history is
  how git knows what we've already taken; rewriting it turns every past
  merge into a future conflict.
- **Take upstream's green commits.** Sync to the newest upstream commit
  whose CI passed, not blindly to the tip.
- **The nightly pipeline** (the runbook: `upstream-sync.md`), on a Mac,
  as GitHub Actions is off for Stemcells: `install-nightly-sync` (opt in)
  has launchd run it at 03:00, on AC power and when the Mac isn't busy.
  1. `sync-upstream` merges on a branch, resolves conflicts in upstream's
     tests itself, and writes generated files (the lockfile, the route
     tree) again with their generators instead of merging them.
  2. `sync-upstream --gates`: drift, nothing reporting on the person, types,
     lint, our tests, upstream's suites, the builds and a headless boot.
  3. If green, `sync-upstream --pr` opens the pull request, with a report.
     If it conflicts or goes red, one issue says where, and a Cell resolves
     it: upstream's logic wins and our seam goes back on top. With
     `install-nightly-sync --cell` (opt in, as it spends the person's model
     plan at night), a night that stops on a conflict starts that Cell itself.
- **Nothing merges unchecked.** A pull request merges once its exact head
  carries `local-check` = success, which `check-local` records after
  running the `check` gates (`stemcells/AGENTS.md`, Landing).
- **A seam that conflicts twice is a signal.** Move more of it into our
  files or a substitute (rule 7).

## 7. Watch the numbers

- **What a sync costs: conflicts per sync, and the minutes to resolve
  them.** That's the number to keep low. A merge that comes in clean costs
  nothing; a conflict costs a person's or a Cell's attention.
  `stemcells/scripts/sync-stats` replays every upstream merge on main and
  lists the files that conflicted. The pull request that resolves one says
  how many minutes the resolving took.
- **What predicts it: seam files and their heat.** `drift` lists every
  upstream file we change, with upstream's commits to it in the last 90
  days, and marks a file over 90 as hot: upstream edits it about every day,
  so every nightly sync can conflict there. The file count alone predicts
  little. Most seam files are cold and never conflict, and new files never
  do.
- **The rule:** a seam in a hot file, or one that has conflicted twice,
  gets a substitute or an extension point before a new feature
  touches that file.
- **The guard: a budget per hot file.** `seams.md`'s Hot-file budget gives
  each hot file the lines and hunks we may change in it, and why. `drift`
  fails when a file passes its row, when a row gives no reason, and when a
  hot file with no row grows. A row only goes down: when `drift` says a
  file is under its budget, lower the row in the same pull request. Raising
  one is a decision a reviewer sees, with its reason beside it. Every sync
  report and drift pull request carries `drift --summary`, the totals and
  hot files before and after.

Why 90: on 2026-10-21, seam heat over 60 days ran from 78 to 310 for the
eleven hottest files and 50 or less for the rest, with nothing in between.
90 days to 90 commits is the same line. The first measured sync took 21
upstream commits and conflicted in 2 files, both test expectations; its
conflicts took about 2 minutes to resolve, and its checks about 20.

## The name transform

Upstream writes "T3 Code" in hundreds of messages, across files it edits
every week. A seam on each of them made the name the fork's largest family
of conflicts: the sync of 2026-10-21 conflicted in 29 files, 12 of them
only or mostly over lines where we had swapped the name, most in upstream's
tests that pin those messages.
So the builds rename it instead (the web app, the server, the phone and
the desktop app), and their sources stay upstream's
(`stemcells/brand/nameTransform.ts`).

- **Not a patch stack.** A patch is keyed on positions: it says which lines
  to change, and breaks when upstream moves them. The transform is keyed on
  content: each build reads upstream's source as it is that day and renames
  the exact words "T3 Code" wherever they stand, so upstream can move,
  rewrite or add them and there's nothing to re-apply. Nothing is written
  back to the sources; git merges upstream's files as upstream wrote them.
- **What it never touches** is listed, not guessed: `KEPT` names each
  place that keeps T3's name, by its file and words only that place says,
  and why: what only the model reads,
  names another program keys on, what's written to disk (the desktop app's
  old profile folders and its `t3` launcher's marker), and T3's own
  product, files and releases. It keeps places, never files, so a name
  upstream adds to a kept file says Stemcells like any other, and words
  upstream says again fail `nameTransform.test.ts`. It renames
  whole words only, never inside a path, an id or a longer word, and never
  in our folders, tests, `LICENSE` or the notices.
- **It can't drift silently.** A Vite or `pack` build, and the phone's
  Metro build, fail when a line says the name somewhere it can't rename
  that `KEPT` doesn't name, and when a module they bundle says "T3 Code"
  outside its own file's kept words. The words are matched whole, however
  the build prints them (no spaces, another quote, an escape), and only for
  their file: a bare "T3 Code", the name in other words, or a kept place's
  words in another file, a dependency or our own folders, fails. A Vite or
  `pack` build also fails when it renamed nothing. `check-app-name.ts`
  checks an install's archive against every entry's words, and
  `nameTransform.test.ts` fails on kept words upstream removed or said
  again.
- **The vocabulary rides it.** Cell for thread, Subcell for subagent or
  agent, Flying for Working: each was a seam on a line upstream wrote, and
  two of upstream's tests were edited to expect them. "thread" can't be
  renamed wherever it stands, as the name is: it's in code, ids and what
  only models read too. An i18n message (the text of a ``gt`…` ``,
  ``msg`…` `` or `plural`/`part` template, or of `<T>…</T>`) is words a
  person reads by construction, though, so the same hook says Cell for
  thread in every one, by rule (`stemcells/brand/cellWords.ts`): whole
  words in the message's runs of text, never a placeholder, a plural's or
  select's key, an id (`thread.new`) or a place its keep-list names with
  why. A message upstream adds follows with no entry.
  GT keys each language's catalog by a hash of the English source, so the
  builds also file each rewritten message's translation under the hash of
  its new text, by GT's own hash, and another language still finds it.
  `cellWords.test.ts` fails when a message in the sources still says
  thread after the transform, or a catalog message that says it is one the
  transform can't see. A word table (`stemcells/brand/wordTable.ts`) keeps
  the rest: Subcell, Flying, a casual chat, and a thread only where ours
  says something else or the words aren't a message. It names each place by
  its file and upstream's exact words on one line, with ours for the part
  that changes, and wins over the rule there. Every entry is held to its
  file: a build fails when the file says the words fewer or more times than
  the entry does, or is gone. A swap that would span lines stays a seam;
  sentences upstream assembles at runtime stay with the substitutes that
  rewrite them.
- **Tests and source runs see upstream's words.** Tests run upstream's
  code as written, so upstream's tests pass unedited. The server run from
  source (`pnpm dev:server`) isn't built and says T3 Code; that's
  accepted.
- **Source maps** carry upstream's source, words and all; the output check
  reads code, not maps.

## What we don't do, and why

- **No patch stacks** (patch files re-applied on each update). Git can't
  see through them, so every update re-solves the same conflicts. Real
  merges remember. The name transform isn't one: it's keyed on words, not
  positions (above).
- **No vendoring of upstream as a package.** Their packages are private,
  unversioned and change together. A copy would freeze us on old code.
- **No long-lived side branches.** Anything that lives outside `main`
  drifts twice: from us and from upstream.
