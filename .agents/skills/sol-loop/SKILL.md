---
name: sol-loop
description: Review a change with OpenAI's GPT Sol in a loop until writer and reviewer agree, before it lands. Use only when the person says "sol loop" (or /sol-loop); never on your own.
---

# sol-loop: a second lab reads the change

A model from another lab reviews the change, read-only, in at most 3 rounds.
You check each finding yourself, fix the real ones with the smallest change,
and push back on the rest. The goal is a more correct change, not a bigger
one: fight scope creep.

Adapted from `sol-loop` in [t3dotgg/tstack](https://github.com/t3dotgg/tstack)
(MIT License, Copyright (c) 2026 Theo Browne).

## Budget

- 3 rounds. Round 1 reads the whole change; later rounds read only the code
  changed since and the findings still open.
- Extend to 5 only for security, permissions, auth, data loss or
  state/concurrency, while a blocker or should stays open with evidence, or
  when the person asks.
- Stop early when a round returns only nits. Declined nits, comment, doc or
  format fixes, and trimming low-value tests need no new round.
- One reviewer, and it starts no agents of its own.
- Keep a ledger: id, severity, outcome. Never guess one.

## 1. Scope

Work in your own worktree (`stemcells/AGENTS.md`). `git status --short`: never
stash or discard; if unrelated changes are mixed in and don't separate by
path, stop and ask. After `git fetch origin`, the base is
`git merge-base HEAD origin/main` (for a pull request, its `baseRefName`).
The change is base to working tree, untracked files included; use the same
diff command every round.

Write the intent and what is out of scope in 1-2 sentences. Run the checks
that cover the change first; never send code the change breaks. Name checks
that are missing or already failing on main.

## 2. Start Sol

`orchestrator_capabilities` with `search: "sol"`; pick the newest GPT Sol on
the `codex` provider unless the person named one. Never hardcode an id. If no
provider offers Sol, say so and stop; never swap in another model.

Each round is a fresh `delegate_task`: `role: "review"`, `mode: "async"`,
`target: { providerInstanceId, model, options: { reasoningEffort: "medium" } }`,
a new `clientRequestId`. Keep the `taskId`. Don't edit the scoped files while
it reads, don't poll, and don't start a second reviewer. A timeout, an error
or no reply is not an approval: cancel, then start again with the ledger.

Round 1 brief (the child sees no history):

```
Review only. Do not edit, commit, push, comment on pull requests, or start agents.
Repo: <abs path of the worktree>  Base: <sha>  Intent: <intent>  Out of scope: <scope>
Checks: <what ran and its result>
See: git diff <base> [-- <paths>]; git status --short (read untracked files).
Read the surrounding code. Find bugs, broken callers, and mismatch with the intent.
Skip style unless it hides a bug. Hold to the smallest change. Flag code, guards or
tests the intent doesn't need (name the fix: delete, trim or fold). Ask for a test
only when you name the realistic future regression and why existing checks miss it.
Other paths, rare cases, small perf and extra compatibility are nits.
blocker = the intended case is wrong. should = a real bug callers will hit, within
the intent. nit = the rest.
Reply:
VERDICT: APPROVE or CHANGES
S1 [blocker|should|nit] <file>:<line> <claim>. Fix: <suggestion>   (keep ids stable)
```

## 3. Answer the findings

Judge each finding and its severity yourself: another path, a rare case, a
small cost, or a bare "add a test" is a nit whatever its label.

- Agree: the smallest fix; prefer deleting or narrowing over a new lock,
  cache, helper or option. Prove it (a repro, a throwaway test, a runtime
  check). Keep a test only if it clears the keep bar in
  `docs/internals/15_testing.md`.
- Disagree: say why, with evidence (file:line, a test, output).
- Out of scope or a nit: decline in one line and list it as a follow-up.

Re-run the checks and `git diff --shortstat <base>`. If review grew the diff,
cut first. Never agree just to end the loop.

## 4. Next round

Only while budget remains and a blocker or should is open, or behavior
changed since the last approval. Send the round 1 brief, the ledger
(`fixed:` / `disagree:` / `declined:` with evidence), the same base diff and
what changed since. Ask Sol to mark each old id `resolved` or
`still open: <reason>` and to read only open ids and changed code.

## 5. Stop and land

- Agreed: APPROVE on the current behavior, nothing blocker or should open,
  and no concern of your own. Then land it the usual way (push, pull request,
  `check-local`, merge). Add above the model line of the pull request body:
  `Reviewed with sol-loop: <N> rounds with <model>. Sol verdict: approved`.
- Stuck: an item still disputed after two replies, or the budget ends. Give
  both sides in 2-3 lines each and ask the person with the question tool.
  The end of the budget is not an approval. Don't push during the loop.

Report: rounds, model, what Sol changed, diff size before and after, each
finding fixed or declined with its reason, and whether it landed.
