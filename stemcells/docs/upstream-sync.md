# Taking upstream's work: the runbook

How Stemcells takes T3 Code's work, step by step, for a person or a Cell.
Why it works this way is in `fork.md`; this is what to type.

A Cell runs the whole of it as one playbook: `/t3-sync`
(`.agents/skills/t3-sync/SKILL.md`, which Claude Code finds through
`.claude/skills/`). It holds the outbound gate first (nothing reports on the
person), then merges, runs the gates, and sorts upstream's commits into what
comes free, what we adopt, what of ours we retire and what we skip. The sync
pull request carries that report, and each adopt or retire item gets a small
pull request of its own.

Every night a Mac that opted in (`stemcells/scripts/install-nightly-sync`)
runs the same commands you run by hand. GitHub Actions is off for
Stemcells, so nothing runs them in the cloud. When a night goes through, a
pull request "Take upstream at <sha> (N commits)" waits for its merge. When
it stops, the issue "Upstream sync needs a hand" says where, and this page
says what to do. A Mac that also opted in to it hands a night's merge
conflict to a Cell ([A Cell takes the conflict](#a-cell-takes-the-conflict)).

| Command                                        | What it does                                                                                                                                                                                                                                                                 |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `stemcells/scripts/sync-upstream`              | Merges upstream's newest commit whose own CI passed into `sync/upstream-<sha>`, a branch from `origin/main`. Conflicts in upstream's tests resolve themselves, and generated files are written again. Exits 3 on anything else, printing each file with the seams it touches |
| `stemcells/scripts/sync-upstream --regenerate` | During a merge, once the last conflict is resolved: generated files that conflicted take upstream's side, every generator runs, and what it wrote is staged                                                                                                                  |
| `stemcells/scripts/sync-upstream --gates [G…]` | Runs the gates on this tree: all of them, or only the ones named                                                                                                                                                                                                             |
| `stemcells/scripts/sync-upstream --pr`         | Pushes this branch and opens its pull request, or refreshes it, with the report as its body                                                                                                                                                                                  |
| `stemcells/scripts/sync-upstream --report`     | Prints the report: outbound first (new lines in `outbound.txt`, the call sites upstream added that may contact someone, the runtime gate's last run), then commits by kind, seams upstream touched, conflicts, new dependencies, the test count                              |
| `stemcells/scripts/sync-upstream --check`      | All of it in one go: merge, gates, pull request                                                                                                                                                                                                                              |
| `stemcells/scripts/sync-upstream --nightly`    | `--check`, then the issue kept up to date: rewritten when it stops, closed when it goes through or finds nothing new                                                                                                                                                         |
| `stemcells/scripts/check-local <pull request>` | The `check` gates on a clean checkout of the pull request's branch tip on origin, recorded on it as `local-check`, which a merge needs (`stemcells/AGENTS.md`, Landing)                                                                                                      |

On a busy Mac, `VITEST_MAX_WORKERS=2` before any of them keeps tests from
timing out under the load; `check-local` and the nightly set it themselves.

## When the nightly stops

1. **A worktree of your own.** Never the main checkout; the script refuses it.

   ```sh
   git fetch -q origin && git worktree add --detach ../Stemcells-wt/upstream-sync origin/main
   cd ../Stemcells-wt/upstream-sync && pnpm install --frozen-lockfile --prefer-offline
   ```

2. **Merge.** `stemcells/scripts/sync-upstream`. It merges on
   `sync/upstream-<sha>` and resolves conflicts in upstream's test files by
   itself (`stemcells/scripts/resolve-test-seams.mjs`): our only edits there
   are expectations that pin a name our seams change, so it takes upstream's
   file and puts each of our line swaps back where upstream still has the
   line. A test upstream deleted, or rewrote past our edits, loses its
   row under `stemcells/seams/` with it. What's left is printed with its
   seams.

   Generated files are never merged. The lockfile, the web's route tree,
   the phone's theme files and the agent context budget are each written by
   a tool from the rest of the tree (the list is `GENERATED` in
   `sync-upstream`). One that conflicted takes upstream's side, then every
   generator runs on the merged tree and what it wrote is staged, so the
   merge commit carries them. A generator that fails stops the sync, with
   exit 6 and its file's name: fix what it reads, then
   `stemcells/scripts/sync-upstream --regenerate`.

3. **Resolve what's left.** Upstream's logic wins, and our seam goes back on
   top:
   - Take upstream's side (`git checkout --theirs <file>`), then make the
     edit the file's row under `stemcells/seams/` describes, and no more.
   - When upstream moved the code a seam edits (split a file, renamed a
     function), the seam moves with it: edit the new file, rename the file in
     its row, and point the contract tests that read the old file
     at the new one.
   - When upstream stopped exporting something our adapter reads, add the
     one-word `export` back as a seam with a row, or read it another way.
   - Never put one of our words (Cell, Subcell, Flying) back into a view
     upstream wrote: the builds say Cell in every message by rule
     (`stemcells/brand/cellWords.ts`) and swap the rest
     (`stemcells/brand/wordTable.ts`). When a gate says the word table no
     longer fits, upstream reworded that line or said it somewhere new: fix
     the entry it names. When `cellWords.test.ts` fails, upstream writes a
     message a way the rule doesn't read yet: teach `cellWords.ts`, or keep
     the place with why.
   - Never a generated file by hand: the merge already took upstream's side
     of each. Generators read the merged tree, so they wait for the last
     conflict: once it is resolved, `stemcells/scripts/sync-upstream
     --regenerate` writes and stages them.
   - Never a file that is all ours (`OURS` in `sync-upstream`: the readme):
     the merge already kept it. What upstream changed in its own is worth a
     read (the report lists it as a touched seam), never a merge.
   - Never rebase or squash: `git add` the files and `git commit` keeps the
     merge.

   A seam that conflicts twice is a signal (`fork.md`, rule 7): move it into
   our files, a substitute, or an extension point upstream can take.

4. **Gates.** `stemcells/scripts/sync-upstream --gates`. When one fails:

   | Gate                                                   | It checks                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | When it fails                                                                                                                                                                                                                                                                                                                                                                                                                |
   | ------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
   | `drift`                                                | Every upstream file we change has a seam row, and every row's file still differs from upstream; no upstream test is edited but the ones `stemcells/edited-tests.txt` still lists                                                                                                                                                                                                                                                                                                                                                                            | `DRIFT`: add the row, or undo the edit. `STALE`: drop the file from its row. `TEST`: restore upstream's test; that list only shrinks                                                                                                                                                                                                                                                                                         |
   | `outbound`                                             | Nothing reports on the person: every host the shipped code names, and every file naming an install or anonymous id, an update feed or a crash reporter, is in `stemcells/outbound.txt` with why; no analytics, crash-reporting or tracing package                                                                                                                                                                                                                                                                                                           | Read what the new code does with it. If it reports on the person or phones T3 (analytics, crash reports, update feeds, install ids), turn it off with a seam (`seams.md`, No telemetry). If not (a provider's API, a doc link), add a line to `outbound.txt` saying why. A line the code no longer needs goes                                                                                                                |
   | `typecheck`                                            | Marketing’s Astro types                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Usually inside `stemcells/upstream/`, our one place that imports upstream: fix the adapter                                                                                                                                                                                                                                                                                                                                   |
   | `lint`                                                 | The Effect build of Oxlint checks types, Effect diagnostics and lint rules together                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Follow the rule as upstream does in its own code. A disable comment only where upstream would use one too: nothing can mark the moment, and the comment says why                                                                                                                                                                                                                                                             |
   | `ours`                                                 | Our tests and contract tests, each app's with its own config, our web browser tests, and the phone's whole suite, upstream's tests beside our seams included                                                                                                                                                                                                                                                                                                                                                                                                | A contract test names the upstream behaviour that moved: follow it in the adapter, the seam or the substitute, then in the test                                                                                                                                                                                                                                                                                              |
   | `upstream-packages`, `upstream-web`, `upstream-server` | Upstream's own suites, as its CI splits them, on our tree                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Mostly a test our change breaks. Never edit it: name it in `stemcells/upstream-skips.txt` with why, and the gates leave it out; our own case goes in a file of ours. Upstream's suites need the Node version in `package.json`’s `engines`, first on PATH; the gates say when another one runs. On a busy Mac some time out at 15 s: run with `VITEST_MAX_WORKERS=2`, or the file alone, before reading a timeout as a break |
   | `build`                                                | The web, server and desktop builds, and upstream's preload check                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |                                                                                                                                                                                                                                                                                                                                                                                                                              |
   | `boot`                                                 | The built server starts on a scratch home, and in headless Chromium its page wears Stemcells' look, a chat opens on its composer, and nothing is asked of any host but the server (`stemcells/scripts/boot-smoke.mjs`)                                                                                                                                                                                                                                                                                                                                      | Run it alone after `--gates build`; it prints what the server said and saves the page as it was                                                                                                                                                                                                                                                                                                                              |
   | `outbound-live`                                        | Whom the running app contacts: the built desktop app is used for a few minutes in the desktop lab (a fake CLI for every provider, a scratch home, no account of the person's) while Chromium's net log, every Node process's lookups and sockets (`stemcells/lab/net-watch.cjs`) and `lsof` over the whole process tree are recorded. Nothing is let out meanwhile: names resolve to nothing and sockets beyond loopback are refused. Anything beyond loopback fails, unless `outbound.txt` lists it as `live` with why (`stemcells/lab/outbound-live.mjs`) | Read where the host comes from (the table says which record saw it, the URL a fetch asked for, and what the drive was doing then) and turn it off with a seam or a substitute, as for `outbound`. Its result is the top of the report; run it after `--gates build`                                                                                                                                                          |
   | `workflows`                                            | Upstream's workflows stay switched off on this repository. GitHub can't switch one off before it reaches `main`, and starts a new one switched on, so the gate names the sync's new ones                                                                                                                                                                                                                                                                                                                                                                    | `stemcells/scripts/sync-upstream --workflows-off` right after the sync merges, and whenever the gate finds one on                                                                                                                                                                                                                                                                                                            |

   Upstream's own CI runs its suites on Linux. On a Mac, the gates leave
   out the cases documented in `sync-upstream` and run the preload check as
   Linux would.

   `vp run check:changed`'s i18n step fails by design. Main keeps
   upstream's GT catalogs byte for byte, and our seams and views add and
   replace strings GT's scan finds, so its `gt generate --check` never
   matches. Those strings render in English without a key. Regenerating
   would rewrite catalogs upstream edits daily on every sync, so no gate
   runs that step.

5. **Pull request.** `stemcells/scripts/sync-upstream --pr`. Add how many
   minutes resolving took (`fork.md`, rule 7), and anything upstream shipped
   that we should adopt into our layer. While it waits, main moves: merge
   it in (`git merge origin/main`, never a rebase) and run the gates again.
   Main's newest work meets upstream's new rules and moved files for the
   first time here, and a pull request's own checks run on it merged with
   main.

6. **Merge it with a merge commit** (`gh pr merge --merge`), never squash or
   rebase, once its head carries `local-check` = success
   (`stemcells/scripts/check-local <pull request>`). Then remove your
   worktree. The nightly closes the issue the next time it goes through.

## The nightly

- Opt in on one Mac: `stemcells/scripts/install-nightly-sync` (with the
  Node upstream's `engines` names first on PATH, and again when that
  changes). It installs a launchd job, `sh.stemcells.nightly-sync`,
  that runs `nightly-sync` at 03:00. `--print` shows the job without
  installing it, and `--remove` takes it away.
- `nightly-sync` goes ahead only on AC power, when the load average is
  under the Mac's number of cores (`STEMCELLS_SYNC_MAX_LOAD` at install
  sets another), and when no other `sync-upstream` runs. Then, at low
  priority, `sync-upstream --nightly` runs in a fresh worktree of a clone
  of its own. `nightly-sync --dry-run` says whether a run now would go
  ahead. It logs to `~/Library/Logs/stemcells-nightly-sync.log`.
- The job never reads the checkout you work in. That checkout sits under
  `~/Documents`, and a launchd job reading there raises a privacy prompt
  that holds every Documents read on the Mac until someone answers it. The
  script and its clone live in
  `~/Library/Application Support/sh.stemcells.nightly-sync`.
- It pushes with gh's credential, which may push upstream's workflow-file
  changes.
- It keeps one issue: opened or rewritten each night it stops (with the
  files, their seams and the failing gates' last lines), closed the night a
  sync goes through or finds nothing new.
- `.github/workflows/stemcells-sync.yml` does the same on Linux if Actions
  is ever switched back on. It needs the repository secret
  `STEMCELLS_SYNC_TOKEN` to push upstream's workflow changes: a
  fine-grained token for this repository only, with read and write on
  Contents, Pull requests, Issues and Workflows.

### A Cell takes the conflict

Off unless you ask for it. By default a night that stops waits for a person.
To have a night that stops on a merge conflict start a Cell that takes the
sync from there, run this in the repository's checkout, with Stemcells open:

```sh
stemcells/scripts/install-nightly-sync --cell .
```

- **It spends your model plan while you sleep.** One Cell per upstream
  commit, and each runs the whole t3-sync skill: it reads the day's commits,
  resolves the conflicts, runs every gate, and opens the pull request and
  its follow-ups. That is a long session. How much of a plan it takes has
  not been measured. A night that goes through, is skipped, or stops for
  another reason spends nothing.
- `--cell <project>` takes the Stemcells project of this repository: a
  folder in it (`.`), or its id. The installer asks the running app for the
  id, so a closed app or a folder that is no project fails then, and not at
  03:00. `--provider <id> --model <slug>` name the Cell's model, as
  `t3 thread start` takes them; without them it is the project's default.
- **Off again:** `stemcells/scripts/install-nightly-sync` without `--cell`.
  `--remove` takes the whole job away.
- The Cell works in a worktree of its own that the app makes. It ends where
  a clean night does: a pushed pull request that carries `local-check`,
  merged by the skill's own rule (its step 5). Where the skill needs a
  person, such as deleting code of ours that upstream now covers, it says so
  on the issue and stops.

What a night does, by how `sync-upstream --nightly` ends:

| Exit  | The night                                                                    | With `--cell`                                                        |
| ----- | ---------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| 0     | Went through, or found nothing new: the pull request waits, the issue closes | The same                                                             |
| 3     | A merge conflict: the issue lists the files and their seams                  | The same, then one Cell for that upstream commit, named on the issue |
| 4     | A gate failed on the merged tree: the issue quotes it                        | The same: no Cell                                                    |
| 5     | GitHub refused the push: the issue says why                                  | The same: no Cell                                                    |
| 6     | A generated file's generator failed: the issue names it                      | The same: no Cell                                                    |
| other | The run failed before its gates finished: the issue quotes its last lines    | The same: no Cell                                                    |

The night's exit code and its issue are the same with a Cell or without one.

**When no Cell started**, the night's line in
`~/Library/Logs/stemcells-nightly-sync.log` says why:

- `no new Cell: upstream at <sha> has one already`: one Cell per upstream
  commit. `cells/<sha>` in the nightly's folder
  (`~/Library/Application Support/sh.stemcells.nightly-sync`) holds when it
  started; delete that file to let the next night start another.
- `no Cell: pull request #N takes upstream already`: an open
  `sync/upstream-*` pull request owns the sync. Merge or close it.
- `no Cell: … isn't there`: the app's own `t3` command,
  `~/.stemcells/bin/t3`, is missing. Stemcells writes it each time it opens.
- `no Cell: … thread start failed`: Stemcells wasn't open at 03:00, or
  refused. The line quotes what it said; the issue gets a comment without
  those words, as they name the Mac's folders.
- No such line: the night didn't end on a conflict (its `done (exit N)`
  line says how it ended), or the job isn't opted in.
  `grep -A1 CELL_PROJECT ~/Library/LaunchAgents/sh.stemcells.nightly-sync.plist`
  prints the project when it is.

**When one started and didn't finish**, it is a Cell in Stemcells like any
other: open it. It takes the project's default mode, so a project that asks
before each command leaves it waiting at its first one, and a plan at its
limit holds it until the limit lifts.

## What never happens

- Nothing is posted to upstream's repository. The only call to it reads its
  CI results, to pick a green commit.
- Nothing reports on the person, to T3 or anyone else: the `outbound` and
  `outbound-live` gates, `seams.md` (No telemetry).
- Upstream's workflows never run here.
- Upstream's history is never rebased or squashed.

## Notes from syncs

- 2026-10-21 (136 commits): upstream deleted about 11,000 low-value tests and
  rewrote the rest under new lint rules. Every conflict of the failed night
  was in a test where our seam pinned a name, which is why tests now resolve
  themselves. Its Vitest turned on an on-disk transform cache that doesn't
  know a substitute resolves a module by who imports it, so the web's and
  the phone's test configs turn it off (`seams.md`).
- 2026-10-22 (104 commits): upstream split `ChatView.tsx` and
  `ChatComposer.tsx` into hooks (#23042–#23101). Only those two files
  conflicted. Two of our window-input gates became substitutes of the new
  hooks (`usePasteToFocusComposer`, `useComposerStash`), and the preview
  toggle's gate moved with its code into `useRightPanelActions.ts`. A dozen
  contract tests followed the code they pin into its new files. Upstream
  pinned Node 26.12.1, which its suites now want.
- 2026-10-23 (69 commits): upstream moved the chat's timeline into
  `ThreadTimeline.tsx`, so a streamed reply re-renders only it (#23117).
  ChatView's own entries no longer hold replies, which our media viewer
  read; nothing failed, so read what a seam's data is made of when its
  producer moves. Our timeline substitute now hands the viewer what it
  draws. Upstream's lint now refuses em dashes in strings a person or an
  agent reads, our folders included. Two of upstream's web tests had been
  red on main since #258 and #261: `check-local` runs the quick gates, so a
  substitute's imports and behaviour meet upstream's suites first in a
  sync. A gate started inside Stemcells inherits `ELECTRON_RUN_AS_NODE=1`
  from the app's server, which upstream's desktop artifact test fails on;
  the gates unset it, and `GIT_DIR`, which `git bisect run` exports in a
  worktree: upstream's tests' own `git init` then set `core.bare` on this
  repository.
- 2026-10-27 (45 commits): upstream regrouped Settings (#25651). Its sidebar
  now lists only the pages its groups name, so ours left it silently until
  the `settingsSearch` substitute placed them (`settingsPages.ts`, pinned by
  its test). It also took `/settings/devices` for a page of its own, so ours
  moved to `/settings/your-devices`. Words of ours that name upstream's pages
  went stale with no test failing: after a settings move, grep our folders
  for `Settings ›` and for links to the pages it moved.
- 2026-10-28 (260 commits, #351): upstream rewrote the composer (#25869) and
  replaced the `react-effect-budget` lint rule with `no-unreasoned-state-sync`
  (#26161), so every reasoned effect of ours took the new directive. Its new
  tests pin upstream's model names, which our substitutes rename: they get a
  test seam ("Expects"), as `desktopUpdate.logic.test.ts` does. Two of
  upstream's failures came from the Mac, not our tree: Homebrew's SQLite (the
  `026` migration) and a checkout path with a space, which relay infra's
  `ManagedTunnelLimits.test.ts` reads from an undecoded URL (`%20`).
  A panel layout of upstream's can drop what its strip shows (the draft's
  permissions chip, #353): when a substitute moves a component into a menu,
  check which props the moved layout leaves out.
- 2026-11-08 (835 commits, a week of failed nights): upstream's phone moved
  every screen onto one `AppBar` and deleted the header modules our
  substitutes wrapped; a substitute whose module is gone goes with it, and
  what it showed becomes a follow-up. The phone's `dependency-graph.test.ts`
  catches a cycle through an adapter: an adapter a home row imports must not
  also re-export a Settings screen. Upstream's test of a module we substitute
  runs upstream's module (`UPSTREAM_TESTS_OF_UPSTREAM` in `plugin.ts`).
  `outbound-live` read Chromium's network-change events, which list this Mac's
  own interfaces, as contacts; it skips them now. GitHub's own `dynamic/`
  workflows (the dependency graph) can't be switched off by the API and aren't
  upstream's, so the workflows gate reads `.github/workflows` only. On this
  Mac, upstream's `GuestPage` "follows the end" test fails on upstream's own
  tree, as `026` does.
- 2026-11-09 (160 commits): upstream retired plan mode (#33131) and the
  composer's context ring. A Build on an older Cell's plan keeps its words in
  `needs/actions.ts`, and the ring's substitute moved to the details panel's
  bar. Its one Welcome page replaced the wizard, and first-run clicks in
  `boot-smoke.mjs` and `outbound-live.mjs` press Start now. An iOS-only
  autolinking `exclude` replaces the shared list, so a name left out of the
  phone's build goes in every platform's. Homebrew's Node links a newer
  SQLite than Node's own, and `026` fails on it for that alone.
- 2026-11-12 (758 commits, a failed night): upstream's i18n wrapped Settings
  words in `msg()` and `gt()`; the word table never swaps a wrapped string,
  so another language shows upstream's translation, not ours. Our contract
  tests that match upstream's text moved with it. Upstream now draws a
  question's option previews itself: the phone takes its card, and the web
  keeps our box beside the options and hides upstream's copy. An adapter that
  imports a constant from a module that imports `serverRuntimeStartup.ts`
  closes a loop through `EffectWorker.ts` and leaves upstream's errors
  undefined at load: keep constants in leaf modules. Upstream's
  `vite.config.ts` stamps the page title after our rename unless ours runs
  last. Desktop's test projects ignore `--exclude`, so the Mac-only cases in
  `sync-upstream` are skipped by name. `outbound-live` counts this Mac's own
  addresses as local: upstream's sshd check (#34745) dials its own tailnet
  address. The generated report's commit list passes GitHub's 65,536
  character limit past about 700 commits: link the comparison instead.
- 2026-11-16 (1,383 commits, three failed nights): upstream's connection
  layer now loads the composer's store, so a substitute on that path that
  imports the app's state closes a loop and leaves the connection runtime
  undefined at load: a substitute stays as light as the module it replaces,
  and state is handed in (`firstProject.ts`). Upstream refuses to start
  with a thread-bound MCP tool that lacks `hiddenFromOutsideClients`; only
  `boot` caught it, so run `boot` before reading a typecheck pass as done.
  Resume became the provider's native continuation: a message sent with
  `manualContinuationOfRunId` never reaches the provider, and a provider
  without `resumeTurn` refuses it. A rewritten module takes its seam with
  it (the SQLite checkpoint worker, npm's release age): take upstream's
  file and retire ours rather than port it onto new code. A hot file's
  seam survives upstream's edits best as a one-line body inside upstream's
  own function (`ClaudeAdapterV2.ts`). Playwright's install collects other
  projects' browser builds from the shared cache. To tell a Mac's own
  failure from ours, run the test on a worktree of upstream's commit
  before naming it in `sync-upstream`. "Browser connection was closed", at a
  different file each run, is the test page out of memory, not a test:
  sample the renderers' size during a run, and compare with upstream's
  tree.
- 2026-11-20 (656 commits): upstream translated its UI. Its strings now go
  through `gt()`, `msg()`, `<T>` and `m()`, keyed by the English text in
  per-locale catalogs (`apps/*/src/i18n/translations`), so most word seams
  moved: pass our label into upstream's message rather than replace it. The
  word table matches the wrapped strings, and the name swap rewrites the
  catalogs whole, since their keys are hashes of text that names T3 Code.
  Labels typed by `msg()` are strings: an adapter that relied on a literal
  union narrows them again. Upstream's new `no-untranslated-copy` lint leaves
  our English-only folders out (the root `vite.config.ts`). Upstream's own
  guard against an agent signing a provider out (`sentByPerson`) made our
  `/logout` guard redundant; a seam that shadows upstream's check hides its
  tests' expectations, so read a failure there as ours first. Upstream
  wants Node 26.13.1 and Playwright's chromium 1248.
- 2026-11-23 (416 commits): upstream's Markdown dropped remark (#27866), and
  our remark fence plugins went with it: chart and setting fences now draw
  through a `MarkdownCodeBlock` substitute. A plugin into a library upstream
  can swap out is a seam on that library, so prefer a substitute of upstream's
  own component. Upstream's browser `optimizeDeps.include` lags its new
  imports (tiptap, `effect/reactivity/Atom`): on a cold cache Vite finds them
  mid-run, reloads, and a shard dies at a different file each time. The
  cache keeps what it learns, so run the browser shards until none reloads,
  then the gate. A test run by hand outside the gates needs
  `GIT_CONFIG_GLOBAL=/dev/null` as the gates set it, or a global
  `core.hooksPath` fails upstream's git hook cases.
  A browser shard that sits at `RUN` and never ends is a test file whose
  import never finishes: a `vi.mock` factory awaiting `importOriginal` of a
  module whose imports lead back to it waits on itself, with no timeout to
  end it. Here `needs/stream` reached itself through the needs adapter's
  `ChatMarkdown`. Find the file with `DEBUG=vitest:browser*` (the session
  left busy), then break the cycle.
- 2026-11-24 (503 commits): the first sync under the closed switches and
  refused hosts (`seams.md`, No telemetry). It brought upstream's own fix
  that stops reading Codex and Claude account ids (#42299), and a new phone
  analytics id (#42394) under a name the id words missed: the words now
  match `analytics.device-id` and `AnalyticsDevice`, and the phone answers
  that it has none, as the web does. Upstream's webhook transport asks
  `node:dns` through its own import, which holds the lookup it was loaded
  with: a patch of a built-in needs `syncBuiltinESMExports()`, or an
  `import * as` walks past it. Upstream split `BackgroundThreadContext`
  (now also a side chat) from `HiddenThreadContext`, and the stash shortcut
  went from the first to the second: a context we set for one meaning
  changed meaning under us while every type still matched. Only the
  contract test that pins the source's own line caught it, so pin the line
  that reads a context, not only the context's name. A count that became a
  list (`malformedRecords`) crashed our usage history at runtime; the
  per-package typecheck passed from its cache and only the gate's own run
  showed it, so trust the gate's typecheck, not a filtered rerun.
- 2026-11-27 (603 commits, two failed nights): upstream's one shared
  tooltip (#42671) rewrote every `<Tooltip>` our contract tests read, and
  most of the sixteen conflicts were our import beside its new one. The
  contract tests caught three silent breaks in our panes that no test of
  upstream's would: the minimap now reaches up under a chat header a pane
  doesn't have, the draft overlay became a flex column (our `align-items`
  went sideways), and a moved draft now takes its project's workspace.
  Upstream's analytics took new names and a CI-based default
  (`Config.option`), so "no default key" alone would have left it on; the
  seam keeps `enabled` false. Upstream now exports
  `trackPendingWorkspaceDefault`, which retired our copy of its steps and
  a substitute.
- 2026-11-27, later (65 commits, one conflict): four breaks were ours,
  from the same day's merges, not upstream's. `check-local` runs only the
  quick gates, so upstream's phone suites first met them here. Two were
  import loops: a hook that needs the composer surface, beside helpers the
  rows import (`stemcells/upstream/home.ts`), and a type re-exported from
  the sheet that imports our pick. Upstream's graph counts a static type
  import as an edge; `import()` types it leaves out. Two were the feed seam
  reaching modules upstream's preview test can't load, which now mocks the
  seam module whole. Before merging phone work, run
  `apps/mobile/src/dependency-graph.test.ts`. Upstream's phone moved its
  default text face to the system's on iOS, with a picker; anything of
  ours set from one face's metrics reads the face in use
  (`project/titleMark.ts`).
- 2026-12-03 (1,969 commits): upstream moved to GT v12 (#46460): messages
  are tagged templates (``gt`…${{ name }}` ``, `plural`, `part`), keyed by a
  hash of their structure, and `en.json` holds that structure, not ICU
  strings. Every word-table entry was anchored on `gt("…")`, so all of
  them broke at once and Metro's config stopped loading, which surfaced
  first as knip's 72 "unused files". `cellWords.ts` now reads the new
  forms (renamed imports too) and keys by GT's `hashContent`. GT's compiler
  now reprints each file in a transform ordered `pre`, which Vite runs
  before any unordered transform, our `enforce: "pre"` plugin included: the
  word table met reprinted code and the build failed while every test
  passed. Our transform is ordered `pre` too, and listed first. The lockfile
  generator fails under Node 26.13.1 inside the `.pnpmfile` hook ("Broken
  pipe"); run `--regenerate` with the Node on the default PATH, and never
  `--fix-lockfile`, which bumps unrelated packages. Upstream's docs site
  brought `@vercel/analytics` into the lockfile; a `-` override in
  `pnpm-workspace.yaml` takes it out of the graph (gate zero allows no
  analytics package at all). The phone's thread rows became customizable
  lines (`ThreadRowLines`, #42576): our card lines now wrap upstream's
  element instead of replacing it, which halved that file's drift. A seam
  that wraps a multi-line expression grows whenever upstream edits the
  expression, because the formatter re-indents it: prefer a first operand
  or a first child of ours (`ThreadFeed.tsx`'s footer).
- 2026-12-05 (572 commits, a failed night): upstream's trial Nitro port of
  the phone (#49141) moved the phone's theme, thread feed and `formatBytes`
  into `packages/shared` and `packages/client-runtime`. A phone seam whose
  code moves into a package follows it there, and what it calls moves to
  `stemcells/` at the root (`brand/phoneLook.ts`), so a package never
  imports an app. Upstream's test pruning (#49319) deleted the last users
  of exports our contract tests read, and upstream then made them private:
  read through what stays public (a hook through one render, the search
  filter with every place present, or the source) rather than add an
  `export` back to a hot file. The typecheck gate stops at the first
  package that fails, so the phone's errors hid the web's and the server's:
  rerun it until it passes. Metro's config failing to load, seen first as
  knip's unused files, was again a word-table entry whose file moved.
- 2026-12-10 (904 commits): upstream enabled `minify: true` and
  `charset: "ascii"` on `apps/server/vite.config.ts` and moved to Rolldown
  8.4, which inlines cross-module constants and rewrites `${expr}` bindings
  inside kept strings. `nameTransform.ts` now tracks per-build transformed
  upstream files and kept strings, reserves `CODEX_CLIENT_NAME` in
  `mangle.reserved`, and normalizes `${ident}` bindings in `evenOut` with
  scalar char-code lookback (calling `endsWith` inside the char loop flattens
  V8 ConsStrings in O(N²)). Upstream bumped `engines.node` to `26.14.0`:
  `dbStaging.test.ts` fails under Node 24's SQLite and passes under Node 26
  (keep `--regenerate` on default Node 24 for `.pnpmfile`). Upstream's
  desktop build rewrites `AnnotationStyles.generated.ts` from `PickPreload.ts`;
  discard that untracked diff before running `drift` again.
- 2026-12-12 (813 commits). `effect-tsgo vp lint` now owns the type check
  outside marketing. A standalone folder with TypeScript needs its own
  tsconfig for those diagnostics. The phone's Metro config now prepares
  embedded streams, so a stale entry in the shared word table can fail a
  mobile startup test before the app loads. Fix the first reported entry
  before investigating the other transformer failures.
